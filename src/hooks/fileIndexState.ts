import { removeEntryByPath, removeEntriesByPath, replaceEntryByPath, type FileEntryReplacement } from './fileIndexMutations'

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { FileEntry, FolderNode, ModifiedFile, DocumentStatus, ViewFile } from '../types'

import { hasDocumentRootPath, tauriCall } from './fileIndexCommands'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

import { useUnavailableDocumentRootState } from './useUnavailableDocumentRootState'

function useCurrentDocumentRootGuard(documentRootPath: string) {
  const currentPathRef = useRef(documentRootPath)

  useEffect(() => {
    currentPathRef.current = documentRootPath
  }, [documentRootPath])

  return useCallback((path: string) => currentPathRef.current === path, [])
}

export function useCoalescedAsyncTask<T>(runTask: () => Promise<T>) {
  const inFlightRef = useRef<Promise<T> | null>(null)
  const requestedDuringFlightRef = useRef(false)
  const latestTaskRef = useRef<(() => Promise<T>) | null>(null)

  const task = useCallback(async () => {
    if (inFlightRef.current) {
      requestedDuringFlightRef.current = true
      return inFlightRef.current
    }

    const next = (async () => {
      try {
        return await runTask()
      } finally {
        inFlightRef.current = null
        if (requestedDuringFlightRef.current) {
          requestedDuringFlightRef.current = false
          void latestTaskRef.current?.()
        }
      }
    })()
    inFlightRef.current = next
    return next
  }, [runTask])

  useEffect(() => {
    latestTaskRef.current = task
  }, [task])

  return task
}

export function useNewDocumentTracker() {
  const [newPaths, setNewPaths] = useState<Set<string>>(new Set())

  const trackNew = useCallback((path: string) => {
    setNewPaths((prev) => new Set(prev).add(path))
  }, [])

  const clear = useCallback(() => setNewPaths(new Set()), [])

  return { newPaths, trackNew, clear }
}

export function useUnsavedTracker() {
  const [unsavedPaths, setUnsavedPaths] = useState<Set<string>>(new Set())

  const trackUnsaved = useCallback((path: string) => {
    setUnsavedPaths((prev) => {
      if (prev.has(path)) return prev
      return new Set(prev).add(path)
    })
  }, [])

  const clearUnsaved = useCallback((path: string) => {
    setUnsavedPaths((prev) => {
      if (!prev.has(path)) return prev
      const next = new Set(prev)
      next.delete(path)
      return next
    })
  }, [])

  const clearAll = useCallback(() => setUnsavedPaths(new Set()), [])

  return { unsavedPaths, trackUnsaved, clearUnsaved, clearAll }
}

function usePendingSaveTracker() {
  const [pendingSavePaths, setPendingSavePaths] = useState<Set<string>>(new Set())

  const addPendingSave = useCallback((path: string) => {
    setPendingSavePaths((prev) => new Set(prev).add(path))
  }, [])

  const removePendingSave = useCallback((path: string) => {
    setPendingSavePaths((prev) => {
      const next = new Set(prev)
      next.delete(path)
      return next
    })
  }, [])

  return { pendingSavePaths, addPendingSave, removePendingSave }
}

interface ResolveDocumentStatusOptions {
  path: string
  newPaths: Set<string>
  modifiedFiles: ModifiedFile[]
  pendingSavePaths?: Set<string>
  unsavedPaths?: Set<string>
}

function resolveTransientDocumentStatus({
  path,
  pendingSavePaths,
  unsavedPaths,
}: Pick<ResolveDocumentStatusOptions, 'path' | 'pendingSavePaths' | 'unsavedPaths'>): DocumentStatus | null {
  if (unsavedPaths?.has(path)) return 'unsaved'
  if (pendingSavePaths?.has(path)) return 'pendingSave'
  return null
}

function resolveGitBackedDocumentStatus(file: ModifiedFile | undefined): DocumentStatus {
  if (!file) return 'clean'
  if (file.status === 'untracked' || file.status === 'added') return 'new'
  if (file.status === 'modified' || file.status === 'deleted') return 'modified'
  return 'clean'
}

export function resolveDocumentStatus({
  path,
  newPaths,
  modifiedFiles,
  pendingSavePaths,
  unsavedPaths,
}: ResolveDocumentStatusOptions): DocumentStatus {
  const transientStatus = resolveTransientDocumentStatus({ path, pendingSavePaths, unsavedPaths })
  if (transientStatus) return transientStatus
  if (newPaths.has(path)) return 'new'
  return resolveGitBackedDocumentStatus(modifiedFiles.find((file) => file.path === path))
}

function useModifiedFilesLoader(
  documentRootPath: string,
  isCurrentDocumentRootPath: (path: string) => boolean,
  enabled: boolean,
) {
  const [modifiedFiles, setModifiedFiles] = useState<ModifiedFile[]>([])
  const [modifiedFilesError, setModifiedFilesError] = useState<string | null>(null)

  const runModifiedFilesLoad = useCallback(async () => {
    const path = documentRootPath
    setModifiedFilesError(null)

    if (!hasDocumentRootPath({ documentRootPath: path })) {
      setModifiedFiles([])
      return
    }

    try {
      const files = await tauriCall<ModifiedFile[]>({
        command: 'get_modified_files',
        tauriArgs: { documentRootPath: path, includeStats: false },
        mockArgs: { documentRootPath: path, includeStats: false },
      })
      if (isCurrentDocumentRootPath(path)) setModifiedFiles(files)
    } catch (err) {
      if (!isCurrentDocumentRootPath(path)) return
      const message = typeof err === 'string' ? err : 'Failed to load changes'
      console.warn('Failed to load modified files:', err)
      setModifiedFilesError(message)
      setModifiedFiles([])
    }
  }, [documentRootPath, isCurrentDocumentRootPath])

  const loadModifiedFiles = useCoalescedAsyncTask(runModifiedFilesLoad)

  useEffect(() => {
    if (enabled) loadModifiedFiles()
  }, [enabled, loadModifiedFiles])

  return {
    modifiedFiles,
    modifiedFilesError,
    setModifiedFiles,
    setModifiedFilesError,
    loadModifiedFiles,
  }
}

export function useEntryMutations(
  setEntries: Dispatch<SetStateAction<FileEntry[]>>,
  trackNew: (path: string) => void,
) {
  const addEntry = useCallback((entry: FileEntry) => {
    const normalizedEntry = normalizeFileEntry(entry)
    setEntries((prev) => {
      if (prev.some(e => e.path === normalizedEntry.path)) return prev
      return [normalizedEntry, ...prev]
    })
    trackNew(normalizedEntry.path)
  }, [setEntries, trackNew])

  const updateEntry = useCallback((path: string, patch: Partial<FileEntry>) => {
    setEntries((prev) => {
      let changed = false
      const next = prev.map((entry, index) => {
        if (entry.path === path) {
          changed = true
          return normalizeFileEntry({ ...entry, ...patch }, '', index)
        }
        return entry
      })
      return changed ? next : prev
    })
  }, [setEntries])

  const removeEntry = useCallback((path: string) => {
    setEntries((prev) => removeEntryByPath(prev, path))
  }, [setEntries])

  const removeEntries = useCallback((paths: string[]) => {
    if (paths.length === 0) return
    setEntries((prev) => removeEntriesByPath(prev, paths))
  }, [setEntries])

  const replaceEntry = useCallback((oldPath: string, patch: FileEntryReplacement) => {
    setEntries((prev) => replaceEntryByPath(prev, oldPath, patch))
  }, [setEntries])

  return { addEntry, updateEntry, removeEntry, removeEntries, replaceEntry }
}

export function useFileIndexState(documentRootPath: string, loadModifiedFiles: boolean) {
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [folders, setFolders] = useState<FolderNode[]>([])
  const [hasCompletedInitialLoad, setHasCompletedInitialLoad] = useState(false)
  const [isLoading, setIsLoading] = useState(() => hasDocumentRootPath({ documentRootPath }))
  const [views, setViews] = useState<ViewFile[]>([])
  const tracker = useNewDocumentTracker()
  const pendingSave = usePendingSaveTracker()
  const unsaved = useUnsavedTracker()
  const isCurrentDocumentRootPath = useCurrentDocumentRootGuard(documentRootPath)
  const modified = useModifiedFilesLoader(documentRootPath, isCurrentDocumentRootPath, loadModifiedFiles)

  return {
    entries,
    folders,
    hasCompletedInitialLoad,
    isCurrentDocumentRootPath,
    isLoading,
    modified,
    pendingSave,
    setEntries,
    setFolders,
    setHasCompletedInitialLoad,
    setIsLoading,
    setViews,
    tracker,
    unsaved,
    views,
  }
}

export function useUnavailableIndexRoot(documentRootPath: string, state: ReturnType<typeof useFileIndexState>) {
  const {
      isCurrentDocumentRootPath,
      modified,
      setEntries,
      setFolders,
      setIsLoading,
      setViews,
      tracker,
      unsaved,
    } = state

    return useUnavailableDocumentRootState({
      clearNewPaths: tracker.clear,
      clearUnsaved: unsaved.clearAll,
      isCurrentDocumentRootPath,
      setEntries,
      setFolders,
      setIsLoading,
      setModifiedFiles: modified.setModifiedFiles,
      setModifiedFilesError: modified.setModifiedFilesError,
      setViews,
      documentRootPath,
    })
  }
