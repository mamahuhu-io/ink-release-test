import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react'
import type { FileEntry, FolderNode, ModifiedFile, ViewFile } from '../types'
import type { DocumentRoot } from '../models/documentRoots'

import { clearPrefetchCache } from './useTabManagement'
import { checkDocumentRootAvailability, hasDocumentRootPath, loadDocumentCollections, loadStartupFileIndexData } from './fileIndexCommands'

import {
  recordActiveDocumentRootSnapshot,
  recordActiveDocumentRootUsable,
  recordBackgroundReconciled,
  markStartupPhase,
} from '../lib/startupPerformance'

import { resetFileIndexState } from './fileIndexReset'
import { initialDocumentRootsForPath, replaceLoadedWorkspaceEntries, uniqueWorkspacePathsFromDocumentRoots, workspacePathSetKey } from './documentRootWorkspaceEntries'

import type { useNewDocumentTracker, useUnsavedTracker } from './fileIndexState'

interface InitialFileIndexLoadStateOptions {
  folderDocumentRoots?: DocumentRoot[]
  handleDocumentRootAvailable: (path: string) => void
  path: string
  forceReload: boolean, reloadIfEmpty: boolean
  handleDocumentRootUnavailable: (path: string) => void
  isCurrentDocumentRootPath: (path: string) => boolean
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  setFolders: (folders: FolderNode[]) => void
  setHasCompletedInitialLoad: (hasCompleted: boolean) => void
  setIsLoading: (isLoading: boolean) => void
  setViews: (views: ViewFile[]) => void
  documentRoots?: DocumentRoot[]
}

interface InitialIndexCollectionOptions extends Pick<
  InitialFileIndexLoadStateOptions,
  'folderDocumentRoots' | 'handleDocumentRootUnavailable' | 'isCurrentDocumentRootPath' | 'path' | 'setFolders' | 'setViews'
> {
  shouldApplyChrome: () => boolean
}

interface InitialIndexEntriesResult {
  entryCount: number
  source: 'scan' | 'snapshot'
  unavailable: boolean
}

async function loadInitialIndexCollections(options: InitialIndexCollectionOptions): Promise<boolean> {
  const {
    folderDocumentRoots,
    handleDocumentRootUnavailable,
    isCurrentDocumentRootPath,
    path,
    setFolders,
    setViews,
    shouldApplyChrome,
  } = options
  try {
    const { folders, views } = await loadDocumentCollections({
      documentRootPath: path,
      documentRoots: folderDocumentRoots,
    })
    if (shouldApplyChrome()) {
      setFolders(folders)
      setViews(views)
    }
  } catch (err) {
    const unavailable = await handleUnavailableDocumentRoot({ handleDocumentRootUnavailable, isCurrentDocumentRootPath, path })
    if (unavailable) return true
    console.warn('DocumentRoot chrome load failed:', err)
  }
  return false
}

async function loadInitialIndexEntries(options: Pick<
  InitialFileIndexLoadStateOptions,
  'forceReload' | 'handleDocumentRootAvailable' | 'handleDocumentRootUnavailable' | 'isCurrentDocumentRootPath' | 'path' | 'reloadIfEmpty' | 'setEntries' | 'documentRoots'
>): Promise<InitialIndexEntriesResult> {
  const { handleDocumentRootAvailable, handleDocumentRootUnavailable, isCurrentDocumentRootPath, path, setEntries } = options

  try {
    markStartupPhase('document_root_load_started')
    const { entries, reconciliation, source } = await loadStartupFileIndexData({
      documentRootPath: path,
      documentRoots: initialDocumentRootsForPath(path, options.documentRoots),
      forceReload: options.forceReload,
      reloadIfEmpty: options.reloadIfEmpty,
    })
    if (isCurrentDocumentRootPath(path)) {
      if (source === 'snapshot') recordActiveDocumentRootSnapshot(entries.length)
      handleDocumentRootAvailable(path)
      setEntries((currentEntries) => replaceLoadedWorkspaceEntries({
        entries: currentEntries,
        fallbackDocumentRootPath: path,
        loadedEntries: entries,
        documentRoots: options.documentRoots,
      }))
    }
    void reconciliation?.then((reconciledEntries) => {
      if (!isCurrentDocumentRootPath(path)) return
      recordBackgroundReconciled(reconciledEntries.length)
      setEntries((currentEntries) => replaceLoadedWorkspaceEntries({
        entries: currentEntries,
        fallbackDocumentRootPath: path,
        loadedEntries: reconciledEntries,
        documentRoots: options.documentRoots,
      }))
    }).catch((error: unknown) => {
      console.warn('DocumentRoot background reconciliation failed:', error)
    })
    return { entryCount: entries.length, source, unavailable: false }
  } catch (err) {
    const unavailable = await handleUnavailableDocumentRoot({ handleDocumentRootUnavailable, isCurrentDocumentRootPath, path })
    if (unavailable) return { entryCount: 0, source: 'scan', unavailable: true }
    console.warn('DocumentRoot scan failed:', err)
  }
  return { entryCount: 0, source: 'scan', unavailable: false }
}

async function loadInitialFileIndex(options: InitialFileIndexLoadStateOptions) {
  const { path, isCurrentDocumentRootPath, setHasCompletedInitialLoad, setIsLoading } = options
  let documentRootUnavailable = false
  const chromeLoad = loadInitialIndexCollections({
    ...options,
    shouldApplyChrome: () => !documentRootUnavailable && isCurrentDocumentRootPath(path),
  })

  setIsLoading(true)
  const entriesResult = await loadInitialIndexEntries(options)
  documentRootUnavailable = entriesResult.unavailable
  if (isCurrentDocumentRootPath(path)) {
    setIsLoading(false)
    setHasCompletedInitialLoad(true)
    recordActiveDocumentRootUsable(entriesResult.source, entriesResult.entryCount)
  }
  await chromeLoad
}

export async function handleUnavailableDocumentRoot(options: {
  handleDocumentRootUnavailable: (path: string) => void
  isCurrentDocumentRootPath: (path: string) => boolean
  path: string
}): Promise<boolean> {
  const { handleDocumentRootUnavailable, isCurrentDocumentRootPath, path } = options
  if (!isCurrentDocumentRootPath(path)) return true

  const available = await checkDocumentRootAvailability({ documentRootPath: path })
  if (available !== false) return false
  if (isCurrentDocumentRootPath(path)) handleDocumentRootUnavailable(path)
  return true
}

interface InitialFileIndexLoadOptions {
  folderDocumentRoots?: DocumentRoot[]
  forceReload: boolean, reloadIfEmpty: boolean
  handleDocumentRootAvailable: (path: string) => void
  handleDocumentRootUnavailable: (path: string) => void
  isWorkspacePathLoaded: (path: string) => boolean
  documentRootPath: string
  documentRoots?: DocumentRoot[]
  tracker: ReturnType<typeof useNewDocumentTracker>
  unsaved: ReturnType<typeof useUnsavedTracker>
  isCurrentDocumentRootPath: (path: string) => boolean
  resetReloading: () => void
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  setFolders: (folders: FolderNode[]) => void
  setHasCompletedInitialLoad: (hasCompleted: boolean) => void
  setIsLoading: (isLoading: boolean) => void
  setModifiedFiles: (files: ModifiedFile[]) => void
  setModifiedFilesError: (message: string | null) => void
  setViews: (views: ViewFile[]) => void
}

interface InitialFileIndexLoadSnapshot {
  forceReload: boolean, reloadIfEmpty: boolean
  documentRoots?: DocumentRoot[]
}

interface InitialFileIndexLoadEffectOptions extends Omit<
  InitialFileIndexLoadOptions,
  'forceReload' | 'isWorkspacePathLoaded' | 'reloadIfEmpty' | 'tracker' | 'unsaved' | 'documentRoots'
> {
  clearNewPaths: () => void
  clearUnsaved: () => void
}

function useInitialFileIndexSnapshot(documentRoots: DocumentRoot[] | undefined, forceReload: boolean, reloadIfEmpty: boolean) {
  const loadOptionsRef = useRef<InitialFileIndexLoadSnapshot>({ documentRoots, forceReload, reloadIfEmpty })

  useEffect(() => {
    loadOptionsRef.current = { documentRoots, forceReload, reloadIfEmpty }
  }, [ forceReload, reloadIfEmpty, documentRoots])

  return loadOptionsRef
}

function shouldReuseLoadedWorkspaceEntries(
  path: string,
  loadOptions: InitialFileIndexLoadSnapshot,
  isWorkspacePathLoaded: (path: string) => boolean,
): boolean {
  return !!loadOptions.documentRoots?.length && isWorkspacePathLoaded(path)
}

function resetInitialFileIndexState(options: InitialFileIndexLoadEffectOptions, preserveWorkspaceEntries: boolean) {
  clearPrefetchCache()
  options.setViews([])
  resetFileIndexState({
    clearNewPaths: options.clearNewPaths,
    clearUnsaved: options.clearUnsaved,
    setEntries: preserveWorkspaceEntries ? () => {} : options.setEntries,
    setFolders: options.setFolders,
    setIsLoading: options.setIsLoading,
    setModifiedFiles: options.setModifiedFiles,
    setModifiedFilesError: options.setModifiedFilesError,
    setViews: preserveWorkspaceEntries ? () => {} : options.setViews,
  })
  options.resetReloading()
}

function startReusableWorkspaceChromeLoad(
  options: InitialFileIndexLoadEffectOptions,
  path: string,
  isActivePath: (candidate: string) => boolean,
) {
  void loadInitialIndexCollections({
    handleDocumentRootUnavailable: options.handleDocumentRootUnavailable,
    isCurrentDocumentRootPath: isActivePath,
    path,
    folderDocumentRoots: options.folderDocumentRoots,
    setFolders: options.setFolders,
    setViews: options.setViews,
    shouldApplyChrome: () => isActivePath(path),
  })
}

function startFreshInitialFileIndexLoad(
  options: InitialFileIndexLoadEffectOptions,
  path: string,
  loadOptions: InitialFileIndexLoadSnapshot,
  isActivePath: (candidate: string) => boolean,
) {
  void loadInitialFileIndex({
    handleDocumentRootAvailable: options.handleDocumentRootAvailable,
    path,
    handleDocumentRootUnavailable: options.handleDocumentRootUnavailable,
    isCurrentDocumentRootPath: isActivePath,
    documentRoots: loadOptions.documentRoots,
    folderDocumentRoots: options.folderDocumentRoots, forceReload: loadOptions.forceReload, reloadIfEmpty: loadOptions.reloadIfEmpty,
    setEntries: options.setEntries,
    setFolders: options.setFolders,
    setHasCompletedInitialLoad: options.setHasCompletedInitialLoad,
    setIsLoading: options.setIsLoading,
    setViews: options.setViews,
  })
}

export function useInitialFileIndexLoad(options: InitialFileIndexLoadOptions) {
  const {
    handleDocumentRootAvailable,
    handleDocumentRootUnavailable,
    isWorkspacePathLoaded,
    documentRootPath,
    tracker,
    unsaved,
    isCurrentDocumentRootPath,
    resetReloading,
    setEntries,
    setFolders,
    setHasCompletedInitialLoad,
    setIsLoading,
    setModifiedFiles,
    setModifiedFilesError,
    setViews,
    documentRoots,
    folderDocumentRoots,
    forceReload,
    reloadIfEmpty,
  } = options
  const loadOptionsRef = useInitialFileIndexSnapshot(documentRoots, forceReload, reloadIfEmpty)
  const loadOptionsKey = useMemo(
    () => workspacePathSetKey(uniqueWorkspacePathsFromDocumentRoots(documentRootPath, documentRoots)),
    [documentRootPath, documentRoots],
  )

  useEffect(() => {
    void loadOptionsKey
    const path = documentRootPath
    const loadOptions = loadOptionsRef.current
    const effectOptions = { handleDocumentRootAvailable, handleDocumentRootUnavailable, isCurrentDocumentRootPath,
      resetReloading,
      clearNewPaths: tracker.clear,
      clearUnsaved: unsaved.clearAll,
      setEntries, setFolders, setHasCompletedInitialLoad, setIsLoading, setModifiedFiles, setModifiedFilesError, setViews,
      documentRootPath, folderDocumentRoots,
    }
    const reuseLoadedWorkspaceEntries = shouldReuseLoadedWorkspaceEntries(path, loadOptions, isWorkspacePathLoaded)
    const preserveWorkspaceEntries = reuseLoadedWorkspaceEntries || !!loadOptions.documentRoots?.length
    resetInitialFileIndexState(effectOptions, preserveWorkspaceEntries)

    if (!hasDocumentRootPath({ documentRootPath: path })) return

    let cancelled = false
    const isActivePath = (candidate: string) => !cancelled && isCurrentDocumentRootPath(candidate)
    if (reuseLoadedWorkspaceEntries) {
      startReusableWorkspaceChromeLoad(effectOptions, path, isActivePath)
      return () => { cancelled = true }
    }

    startFreshInitialFileIndexLoad(effectOptions, path, loadOptions, isActivePath)
    return () => { cancelled = true }
  }, [
    handleDocumentRootAvailable,
    handleDocumentRootUnavailable,
    documentRootPath,
    tracker.clear,
    unsaved.clearAll,
    isCurrentDocumentRootPath,
    isWorkspacePathLoaded,
    resetReloading,
    setEntries, setFolders, setHasCompletedInitialLoad, setIsLoading, setModifiedFiles, setModifiedFilesError, setViews,
    loadOptionsRef,
    loadOptionsKey,
    folderDocumentRoots,
  ])
}
