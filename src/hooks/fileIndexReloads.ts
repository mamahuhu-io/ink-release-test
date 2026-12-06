import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileEntry, FolderNode, ViewFile } from '../types'
import type { DocumentRoot } from '../models/documentRoots'
import {
  GITIGNORED_VISIBILITY_CHANGED_EVENT,
  notifyGitignoredVisibilityApplied,
  type GitignoredVisibilityChangedEvent,
} from '../lib/gitignoredVisibilityEvents'
import { clearPrefetchCache } from './useTabManagement'
import { hasDocumentRootPath, loadSelectedRootFolders, loadSelectedRootViews, loadDocumentFolders, loadSavedViews, reloadFileEntries } from './fileIndexCommands'

import { handleUnavailableDocumentRoot } from './fileIndexStartup'
import { useCoalescedAsyncTask } from './fileIndexState'

interface FileIndexReloadOptions {
  folderDocumentRoots?: DocumentRoot[]
  handleDocumentRootAvailable: (path: string) => void
  handleDocumentRootUnavailable: (path: string) => void
  documentRootPath: string
  isCurrentDocumentRootPath: (path: string) => boolean
  loadModifiedFiles: () => Promise<void>
  setEntries: (entries: FileEntry[]) => void
  setFolders: (folders: FolderNode[]) => void
  setViews: (views: ViewFile[]) => void
  documentRoots?: DocumentRoot[]
}

interface EntryReloadOptions extends FileIndexReloadOptions {
  beginReload: () => void
  finishReload: () => void
}

interface CollectionReloadOptions<T> {
  handleDocumentRootUnavailable: (path: string) => void
  isCurrentDocumentRootPath: (path: string) => boolean
  loadCollection: (options: { documentRootPath: string }) => Promise<T[]>
  path: string
  setCollection: (items: T[]) => void
}

async function reloadIndexCollection<T>(options: CollectionReloadOptions<T>): Promise<T[]> {
  const { handleDocumentRootUnavailable, isCurrentDocumentRootPath, loadCollection, path, setCollection } = options
  if (!hasDocumentRootPath({ documentRootPath: path })) return []
  try {
    const items = await loadCollection({ documentRootPath: path })
    if (!isCurrentDocumentRootPath(path)) return []
    const nextItems = items ?? []
    setCollection(nextItems)
    return nextItems
  } catch {
    await handleUnavailableDocumentRoot({ handleDocumentRootUnavailable, isCurrentDocumentRootPath, path })
    return []
  }
}

function useFolderReload({
  folderDocumentRoots,
  handleDocumentRootUnavailable,
  isCurrentDocumentRootPath,
  setFolders,
  documentRootPath,
}: Pick<FileIndexReloadOptions, 'folderDocumentRoots' | 'handleDocumentRootUnavailable' | 'isCurrentDocumentRootPath' | 'setFolders' | 'documentRootPath'>) {
  return useCallback(() => reloadIndexCollection({
    handleDocumentRootUnavailable,
    isCurrentDocumentRootPath,
    loadCollection: folderDocumentRoots?.length
      ? (options) => loadSelectedRootFolders({ ...options, documentRoots: folderDocumentRoots })
      : loadDocumentFolders,
    path: documentRootPath,
    setCollection: setFolders,
  }), [folderDocumentRoots, handleDocumentRootUnavailable, documentRootPath, isCurrentDocumentRootPath, setFolders])
}

function useEntryReload(options: EntryReloadOptions) {
  const {
    beginReload,
    finishReload,
    handleDocumentRootAvailable,
    handleDocumentRootUnavailable,
    isCurrentDocumentRootPath,
    loadModifiedFiles,
    setEntries,
    documentRootPath,
    documentRoots,
} = options
  const runEntryReload = useCallback(async () => {
    const path = documentRootPath
    if (!hasDocumentRootPath({ documentRootPath: path })) return [] as FileEntry[]
    clearPrefetchCache()
    beginReload()
    try {
      const entries = await reloadFileEntries({ documentRootPath: path, documentRoots })
      if (!isCurrentDocumentRootPath(path)) return [] as FileEntry[]
      handleDocumentRootAvailable(path)
      setEntries(entries)
      void loadModifiedFiles()
      return entries
    } catch (err) {
      if (await handleUnavailableDocumentRoot({ handleDocumentRootUnavailable, isCurrentDocumentRootPath, path })) return [] as FileEntry[]
      console.warn('DocumentRoot reload failed:', err)
      return [] as FileEntry[]
    } finally {
      finishReload()
    }
  }, [handleDocumentRootAvailable, handleDocumentRootUnavailable, documentRootPath, documentRoots, beginReload, finishReload, loadModifiedFiles, isCurrentDocumentRootPath, setEntries])

  return useCoalescedAsyncTask(runEntryReload)
}

function useViewReload({
  folderDocumentRoots,
  handleDocumentRootUnavailable,
  isCurrentDocumentRootPath,
  setViews,
  documentRootPath,
}: Pick<FileIndexReloadOptions, 'folderDocumentRoots' | 'handleDocumentRootUnavailable' | 'isCurrentDocumentRootPath' | 'setViews' | 'documentRootPath'>) {


  return useCallback(() => reloadIndexCollection({
    handleDocumentRootUnavailable,
    isCurrentDocumentRootPath,
    loadCollection: folderDocumentRoots?.length
      ? (options) => loadSelectedRootViews({ ...options, documentRoots: folderDocumentRoots })
      : loadSavedViews,
    path: documentRootPath,
    setCollection: setViews,
  }), [folderDocumentRoots, handleDocumentRootUnavailable, documentRootPath, isCurrentDocumentRootPath, setViews])
}

export function useFileIndexReloads(options: FileIndexReloadOptions) {
  const [activeReloads, setActiveReloads] = useState(0)
  const isReloading = activeReloads > 0
  const beginReload = useCallback(() => setActiveReloads((count) => count + 1), [])
  const finishReload = useCallback(() => setActiveReloads((count) => Math.max(0, count - 1)), [])
  const resetReloading = useCallback(() => setActiveReloads(0), [])
  const reloadFolders = useFolderReload(options)
  const reloadDocumentRoot = useEntryReload({ ...options, beginReload, finishReload })
  const reloadViews = useViewReload(options)

  return { isReloading, reloadFolders, reloadDocumentRoot, reloadViews, resetReloading }
}

export function useGitignoredVisibilityReloads(
  reloads: Pick<ReturnType<typeof useFileIndexReloads>, 'reloadFolders' | 'reloadDocumentRoot' | 'reloadViews'>,
) {
  const { reloadFolders, reloadDocumentRoot, reloadViews } = reloads

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleVisibilityChanged = (event: Event) => {
      const { hide } = (event as GitignoredVisibilityChangedEvent).detail
      void Promise.all([
        reloadDocumentRoot(),
        reloadFolders(),
        reloadViews(),
      ]).then(([entries]) => {
        notifyGitignoredVisibilityApplied(hide, entries)
      })
    }

    window.addEventListener(GITIGNORED_VISIBILITY_CHANGED_EVENT, handleVisibilityChanged)
    return () => {
      window.removeEventListener(GITIGNORED_VISIBILITY_CHANGED_EVENT, handleVisibilityChanged)
    }
  }, [reloadFolders, reloadDocumentRoot, reloadViews])
}

export function useInitialFolderSetter(folderDocumentRoots: DocumentRoot[] | undefined, setFolders: (folders: FolderNode[]) => void) {
  const folderDocumentRootsRef = useRef(folderDocumentRoots)

  useEffect(() => {
    folderDocumentRootsRef.current = folderDocumentRoots
  }, [folderDocumentRoots])

  return useCallback((nextFolders: FolderNode[]) => {
    if ((folderDocumentRootsRef.current?.length ?? 0) === 0) setFolders(nextFolders)
  }, [setFolders])
}

export function useIndexCollectionReloadEffect(
  documentRootPath: string,
  reloadFoldersForCurrentDocumentRoot: () => Promise<FolderNode[]>,
  reloadViewsForCurrentDocumentRoot: () => Promise<ViewFile[]>,
) {
  useEffect(() => {
    if (!hasDocumentRootPath({ documentRootPath })) return
    void Promise.all([
      reloadFoldersForCurrentDocumentRoot(),
      reloadViewsForCurrentDocumentRoot(),
    ])
  }, [documentRootPath, reloadFoldersForCurrentDocumentRoot, reloadViewsForCurrentDocumentRoot])
}
