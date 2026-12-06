import { useDocumentGitLoaders } from './useDocumentGitLoaders'
import { useCallback } from 'react'
import type { FolderNode, DocumentStatus } from '../types'
import type { DocumentRoot } from '../models/documentRoots'

import { isDocumentWindow } from '../utils/windowMode'

import { useInitialFileIndexLoad } from './fileIndexStartup'
import { resolveDocumentStatus, useEntryMutations, useFileIndexState, useUnavailableIndexRoot } from './fileIndexState'
import { useFileIndexReloads, useGitignoredVisibilityReloads, useInitialFolderSetter, useIndexCollectionReloadEffect } from './fileIndexReloads'
import { useWorkspaceEntrySync } from './fileIndexWorkspaceSync'

interface FileIndexStartupOptions {
    folderDocumentRoots?: DocumentRoot[]
    reloadIfEmpty: boolean
    setInitialFolders: (folders: FolderNode[]) => void
    state: ReturnType<typeof useFileIndexState>
    unavailableRoot: ReturnType<typeof useUnavailableIndexRoot>
    documentRootPath: string
    documentRootReloads: ReturnType<typeof useFileIndexReloads>
    documentRoots?: DocumentRoot[]
  }

function useFileIndexStartup(options: FileIndexStartupOptions) {
    const {
      folderDocumentRoots,
      reloadIfEmpty,
      setInitialFolders,
      state,
      unavailableRoot,
      documentRootPath,
      documentRootReloads,
      documentRoots,
  } = options

  const isWorkspacePathLoaded = useWorkspaceEntrySync({
    entries: state.entries,
    isCurrentDocumentRootPath: state.isCurrentDocumentRootPath,
    isLoading: state.isLoading,
    setEntries: state.setEntries,
    documentRootPath,
    documentRoots,
  })

  useInitialFileIndexLoad({
    handleDocumentRootAvailable: unavailableRoot.markDocumentRootAvailable,
    handleDocumentRootUnavailable: unavailableRoot.markDocumentRootUnavailable,
    documentRootPath,
    documentRoots,
    forceReload: false,
    reloadIfEmpty,
    folderDocumentRoots,
    isWorkspacePathLoaded,
    tracker: state.tracker,
    unsaved: state.unsaved,
    isCurrentDocumentRootPath: state.isCurrentDocumentRootPath,
    resetReloading: documentRootReloads.resetReloading,
    setEntries: state.setEntries,
    setFolders: setInitialFolders,
    setHasCompletedInitialLoad: state.setHasCompletedInitialLoad,
    setIsLoading: state.setIsLoading,
    setModifiedFiles: state.modified.setModifiedFiles,
    setModifiedFilesError: state.modified.setModifiedFilesError,
    setViews: state.setViews,
  })
}

interface FileIndexResultOptions {
  entryMutations: ReturnType<typeof useEntryMutations>
  gitLoaders: ReturnType<typeof useDocumentGitLoaders>
  state: ReturnType<typeof useFileIndexState>
  unavailableRoot: ReturnType<typeof useUnavailableIndexRoot>
  documentRootReloads: ReturnType<typeof useFileIndexReloads>
}

function useFileIndexResult({
  entryMutations,
  gitLoaders,
  state,
  unavailableRoot,
  documentRootReloads,
}: FileIndexResultOptions) {
  const { modified, pendingSave, tracker, unsaved } = state
  const getDocumentStatus = useCallback((path: string): DocumentStatus =>
    resolveDocumentStatus({
      path,
      newPaths: tracker.newPaths,
      modifiedFiles: modified.modifiedFiles,
      pendingSavePaths: pendingSave.pendingSavePaths,
      unsavedPaths: unsaved.unsavedPaths,
    }), [tracker.newPaths, modified.modifiedFiles, pendingSave.pendingSavePaths, unsaved.unsavedPaths])

  return {
    entries: state.entries,
    folders: state.folders,
    hasCompletedInitialLoad: state.hasCompletedInitialLoad,
    isLoading: state.isLoading,
    isReloading: documentRootReloads.isReloading,
    views: state.views,
    modifiedFiles: modified.modifiedFiles,
    modifiedFilesError: modified.modifiedFilesError,
    unavailableDocumentRootPath: unavailableRoot.unavailableDocumentRootPath,
    ...entryMutations,
    loadModifiedFiles: modified.loadModifiedFiles,
    ...gitLoaders,
    getDocumentStatus,
    reloadDocumentRoot: documentRootReloads.reloadDocumentRoot,
    reloadFolders: documentRootReloads.reloadFolders,
    reloadViews: documentRootReloads.reloadViews,
    markDocumentRootUnavailable: unavailableRoot.markDocumentRootUnavailable,
    addPendingSave: pendingSave.addPendingSave,
    removePendingSave: pendingSave.removePendingSave,
    unsavedPaths: unsaved.unsavedPaths,
    trackUnsaved: unsaved.trackUnsaved,
    clearUnsaved: unsaved.clearUnsaved,
  }
}

export function useFileIndex(
  documentRootPath: string,
  documentRoots?: DocumentRoot[],
  folderDocumentRoots?: DocumentRoot[],
  options: { loadModifiedFiles?: boolean } = {},
) {
  const state = useFileIndexState(documentRootPath, options.loadModifiedFiles !== false)
  const setInitialFolders = useInitialFolderSetter(folderDocumentRoots, state.setFolders)
  const entryMutations = useEntryMutations(state.setEntries, state.tracker.trackNew)
  const gitLoaders = useDocumentGitLoaders(documentRootPath)
  const unavailableRoot = useUnavailableIndexRoot(documentRootPath, state)
  const documentRootReloads = useFileIndexReloads({
    handleDocumentRootAvailable: unavailableRoot.markDocumentRootAvailable,
    handleDocumentRootUnavailable: unavailableRoot.markDocumentRootUnavailable,
    folderDocumentRoots,
    documentRootPath,
    documentRoots,
    isCurrentDocumentRootPath: state.isCurrentDocumentRootPath,
    loadModifiedFiles: state.modified.loadModifiedFiles,
    setEntries: state.setEntries,
    setFolders: state.setFolders,
    setViews: state.setViews,
  })

  useGitignoredVisibilityReloads(documentRootReloads)
  useIndexCollectionReloadEffect(documentRootPath, documentRootReloads.reloadFolders, documentRootReloads.reloadViews)

  useFileIndexStartup({
    folderDocumentRoots,
    reloadIfEmpty: !isDocumentWindow(),
    setInitialFolders,
    state,
    unavailableRoot,
    documentRootPath,
    documentRootReloads,
    documentRoots,
  })

  return useFileIndexResult({ entryMutations, gitLoaders, state, unavailableRoot, documentRootReloads })
}

export { resolveDocumentStatus } from './fileIndexState'
