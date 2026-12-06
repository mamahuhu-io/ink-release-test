import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Tab } from '../hooks/useTabManagement'
import { invoke } from '@tauri-apps/api/core'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useAiWorkspaceWindowBridgeEvents } from '../hooks/useAiWorkspaceWindowBridgeEvents'
import { useAppNavigation } from '../hooks/useAppNavigation'
import { useAutoSync } from '../hooks/useAutoSync'
import { useConflictFlow } from '../hooks/useConflictFlow'
import type { useConflictResolver } from '../hooks/useConflictResolver'
import type { useDocumentActions } from '../hooks/useDocumentActions'
import { syncDocumentRootAssetScope, useDocumentWindowLifecycle } from '../hooks/useDocumentWindowLifecycle'
import { useDocumentChangeBridge } from '../hooks/useDocumentChangeBridge'
import { useDirectoryWatcher } from '../hooks/useDirectoryWatcher'
import { useIndividualDocumentUpdates } from '../hooks/useIndividualDocumentUpdates'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { isActiveElementInsideEditorSurface } from '../utils/appOrchestration'
import { filePathsMatch } from '../utils/filePathIdentity'
import { refreshDocumentWindowChanges } from '../utils/documentWindowRefresh'
import { refreshDocumentChanges } from '../utils/documentChangeRefresh'
import { shouldReplaceSyncedTabEntry } from '../utils/tabEntrySync'
import type { DocumentWindowParams } from '../utils/windowMode'
import { documentRootPathForEntry } from '../utils/workspaces'
import type { useDocumentNavigationContext } from './useDocumentNavigation'

type Options = Pick<ReturnType<typeof useDocumentNavigationContext>, 'resolvedPath' | 'setToastMessage' | 'fileIndex' | 'setGitHistoryRefreshKey' | 'visibleEntries' | 'watchedDocumentRootPaths' | 'filterExternalDocumentPaths' | 'automaticGitEnabled' | 'gitRepoState' | 'gitSurfaces' | 'activeGitRepositoryPaths' | 'settings' | 'scopedDocumentRootPath' | 'dialogs' | 'appLocale'> &
{
  documentFiles: readonly string[]
  documentActions: Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  handleSelectDocument: (entry: FileEntry) => Promise<void>
  documentWindowParams: DocumentWindowParams | null
  openTabWithContent: (entry: FileEntry, content: string) => void
  documentActiveTabPathRef: RefObject<string | null>
  removeDocumentTab: (path: string) => void
  documentActiveTabPath: string | null
  handleReplaceActiveTab: (entry: FileEntry) => Promise<void>
  refreshGitModifiedFiles: () => Promise<void>
  setDocumentTabs: Dispatch<SetStateAction<Tab[]>>
  activeEditorDocumentRootPath: string
  conflictResolver: ReturnType<typeof useConflictResolver>
}

export function useDocumentExternalChanges(options: Options) {
  const { documentActions, resolvedPath, handleSelectDocument, documentWindowParams, openTabWithContent, setToastMessage, documentActiveTabPathRef, removeDocumentTab, documentActiveTabPath, fileIndex, handleReplaceActiveTab, refreshGitModifiedFiles, setGitHistoryRefreshKey, visibleEntries, watchedDocumentRootPaths, filterExternalDocumentPaths, automaticGitEnabled, gitRepoState, gitSurfaces, activeGitRepositoryPaths, settings, setDocumentTabs, activeEditorDocumentRootPath, scopedDocumentRootPath, conflictResolver, dialogs, appLocale } = options
  const { hasUnsavedChanges, isActiveTabContentCurrent, refocusActiveEditor } = useDocumentContentSnapshot({ fileIndex, documentActions, resolvedPath })
  useIndividualDocumentUpdates({ files: options.documentFiles, tabs: documentActions.tabs, setTabs: setDocumentTabs, hasUnsavedChanges })
  useDocumentWindowLifecycle({
    activeTabPath: documentActions.activeTabPath,
    handleSelectDocument,
    documentWindowParams,
    openTabWithContent,
    setToastMessage,
    tabs: documentActions.tabs,
  })
  const { handleFocusedDocumentUpdate, handlePulledDocumentUpdate, refreshGitHistorySurfaces, removeActiveDocument } = useDocumentRefreshCallbacks({ documentActiveTabPathRef, removeDocumentTab, resolvedPath, documentActiveTabPath, hasUnsavedChanges, isActiveTabContentCurrent, fileIndex, handleReplaceActiveTab, refocusActiveEditor, refreshGitModifiedFiles, setGitHistoryRefreshKey, documentWindowParams, visibleEntries })
  useDocumentDirectoryWatcher({ watchedDocumentRootPaths, resolvedPath, handleFocusedDocumentUpdate, filterExternalDocumentPaths })
  const { autoSync } = useDocumentAutoSync({ automaticGitEnabled, gitRepoState, gitSurfaces, activeGitRepositoryPaths, settings, handlePulledDocumentUpdate, refreshGitHistorySurfaces, setToastMessage })
  useDocumentSyncedEntries({ setDocumentTabs, visibleEntries })
  const { documentChangeBridge, entriesByPath, canGoBack, canGoForward, handleGoBack, handleGoForward } = useDocumentAgentBridge({ visibleEntries, documentActions, activeEditorDocumentRootPath, fileIndex, removeActiveDocument, handleReplaceActiveTab, refocusActiveEditor, hasUnsavedChanges, documentActiveTabPathRef })
  const conflictFlow = useConflictFlow({
    locale: appLocale,
    resolvedPath: autoSync.conflictDocumentRootPath ?? scopedDocumentRootPath,
    entries: visibleEntries,
    conflictFiles: autoSync.conflictFiles,
    pausePull: autoSync.pausePull, resumePull: autoSync.resumePull,
    triggerSync: autoSync.triggerSync, reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    initConflictFiles: conflictResolver.initFiles,
    openConflictResolver: dialogs.openConflictResolver,
    closeConflictResolver: dialogs.closeConflictResolver,
    onSelectDocument: documentActions.handleSelectDocument,
    activeTabPath: documentActions.activeTabPath,
    setToastMessage,
  })


  return { autoSync, conflictFlow, documentChangeBridge, handlePulledDocumentUpdate, entriesByPath, canGoBack, canGoForward, handleGoBack, handleGoForward }
}

function useDocumentContentSnapshot(options: Pick<Options, 'fileIndex' | 'documentActions' | 'resolvedPath'>) {
  const { fileIndex, documentActions, resolvedPath } = options
  const unsavedPathsRef = useRef(fileIndex.unsavedPaths)
  useLayoutEffect(() => { unsavedPathsRef.current = fileIndex.unsavedPaths }, [fileIndex.unsavedPaths])
  const hasUnsavedChanges = useCallback((path: string) => unsavedPathsRef.current.has(path), [])
  const documentTabsRef = useRef(documentActions.tabs)
  useEffect(() => {
    documentTabsRef.current = documentActions.tabs
  }, [documentActions.tabs])
  const refocusActiveEditor = useCallback((path: string) => {
    window.dispatchEvent(new CustomEvent('ink:focus-editor', { detail: { path } }))
  }, [])
  const isActiveTabContentCurrent = useCallback(async (path: string) => {
    const activeTab = documentTabsRef.current.find((tab) => filePathsMatch(tab.entry.path, path))
    if (!activeTab) return false

    const request = {
      path: activeTab.entry.path,
      documentRootPath: documentRootPathForEntry(activeTab.entry, resolvedPath),
    }

    try {
      const content = isTauri()
        ? await invoke<string>('read_document_source', request)
        : await mockInvoke<string>('read_document_source', request)
      return content === activeTab.content
    } catch (error) {
      console.warn('Failed to compare active tab content before fileIndex refresh:', error)
      return false
    }
  }, [resolvedPath])

  return { hasUnsavedChanges, isActiveTabContentCurrent, refocusActiveEditor }
}

function useDocumentRefreshCallbacks(options: Pick<Options, 'documentActiveTabPathRef' | 'removeDocumentTab' | 'resolvedPath' | 'documentActiveTabPath' | 'fileIndex' | 'handleReplaceActiveTab' | 'refreshGitModifiedFiles' | 'setGitHistoryRefreshKey' | 'documentWindowParams' | 'visibleEntries'> & Pick<ReturnType<typeof useDocumentContentSnapshot>, 'hasUnsavedChanges' | 'isActiveTabContentCurrent' | 'refocusActiveEditor'>) {
  const { documentActiveTabPathRef, removeDocumentTab, resolvedPath, documentActiveTabPath, hasUnsavedChanges, isActiveTabContentCurrent, fileIndex, handleReplaceActiveTab, refocusActiveEditor, refreshGitModifiedFiles, setGitHistoryRefreshKey, documentWindowParams, visibleEntries } = options
  const removeActiveDocument = useCallback(() => {
    const path = documentActiveTabPathRef.current
    if (path) removeDocumentTab(path)
  }, [documentActiveTabPathRef, removeDocumentTab])
  const refreshDocumentIndex = useCallback(async (
    updatedFiles: string[],
    options: { documentRootPath?: string } = {},
  ) => {
    const updatedDocumentRootPath = options.documentRootPath ?? resolvedPath
    const entries = await refreshDocumentChanges({
      activeTabPath: documentActiveTabPath,
      removeActiveDocument: removeActiveDocument,
      getActiveTabPath: () => documentActiveTabPathRef.current,
      hasUnsavedChanges,
      isActiveTabContentCurrent,
      reloadFolders: fileIndex.reloadFolders,
      reloadFileIndex: fileIndex.reloadDocumentRoot,
      replaceActiveTab: handleReplaceActiveTab,
      refocusActiveEditor,
      shouldRefocusActiveEditor: isActiveElementInsideEditorSurface,
      updatedFiles,
      documentRootPath: updatedDocumentRootPath,
    })
    await refreshGitModifiedFiles()
    return entries
  }, [
      removeActiveDocument,
      handleReplaceActiveTab,
      isActiveTabContentCurrent,
      documentActiveTabPath,
      documentActiveTabPathRef,
      refocusActiveEditor,
      refreshGitModifiedFiles,
      resolvedPath,
      fileIndex.reloadFolders,
      fileIndex.reloadDocumentRoot,
      hasUnsavedChanges,
    ])
  const handlePulledDocumentUpdate = useCallback(async (updatedFiles: string[], documentRootPath: string) => {
    await refreshDocumentIndex(updatedFiles, { documentRootPath })
  }, [refreshDocumentIndex])
  const refreshGitHistorySurfaces = useCallback(() => {
    setGitHistoryRefreshKey((key) => key + 1)
  }, [setGitHistoryRefreshKey])
  const handleFocusedDocumentUpdate = useCallback(async (updatedFiles: string[]) => {
    if (!documentWindowParams) {
      await refreshDocumentIndex(updatedFiles)
      return
    }

    await refreshDocumentWindowChanges({
      activeTabPath: documentActiveTabPath,
      applyEntry: (entry) => {
        if (visibleEntries.some((current) => filePathsMatch(current.path, entry.path))) {
          fileIndex.updateEntry(entry.path, entry)
        } else {
          fileIndex.addEntry(entry)
        }
      },
      removeActiveDocument: removeActiveDocument,
      currentEntries: visibleEntries,
      getActiveTabPath: () => documentActiveTabPathRef.current,
      hasUnsavedChanges,
      isActiveTabContentCurrent,
      paths: updatedFiles,
      refreshFullIndex: refreshDocumentIndex,
      reloadEntry: async (path) => {
        const request = { path, documentRootPath: resolvedPath }
        return isTauri()
          ? invoke<FileEntry>('read_file_entry', request)
          : mockInvoke<FileEntry>('read_file_entry', request)
      },
      replaceActiveTab: handleReplaceActiveTab,
      refocusActiveEditor,
      shouldRefocusActiveEditor: isActiveElementInsideEditorSurface,
      documentRootPath: resolvedPath,
    })
  }, [
    removeActiveDocument,
    handleReplaceActiveTab,
    refreshDocumentIndex,
    hasUnsavedChanges,
    isActiveTabContentCurrent,
    documentActiveTabPath,
    documentActiveTabPathRef,
    documentWindowParams,
    refocusActiveEditor,
    resolvedPath,
    fileIndex,
    visibleEntries,
  ])

  return { handleFocusedDocumentUpdate, handlePulledDocumentUpdate, refreshGitHistorySurfaces, removeActiveDocument }
}

function useDocumentDirectoryWatcher(options: Pick<Options, 'watchedDocumentRootPaths' | 'resolvedPath' | 'filterExternalDocumentPaths'> & Pick<ReturnType<typeof useDocumentRefreshCallbacks>, 'handleFocusedDocumentUpdate'>) {
  const { watchedDocumentRootPaths, resolvedPath, handleFocusedDocumentUpdate, filterExternalDocumentPaths } = options
  useEffect(() => {
    if (watchedDocumentRootPaths.length === 0) return
    let cancelled = false
    for (const documentRootPath of watchedDocumentRootPaths) {
      void syncDocumentRootAssetScope(documentRootPath).catch((err) => {
        if (!cancelled) console.warn('[fileIndex] Failed to sync asset scope:', err)
      })
    }
    return () => {
      cancelled = true
    }
  }, [watchedDocumentRootPaths])
  useDirectoryWatcher({
    documentRootPath: resolvedPath,
    documentRootPaths: watchedDocumentRootPaths,
    onFilesChanged: handleFocusedDocumentUpdate,
    filterChangedPaths: filterExternalDocumentPaths,
  })
}

function useDocumentAutoSync(options: Pick<Options, 'automaticGitEnabled' | 'gitRepoState' | 'gitSurfaces' | 'activeGitRepositoryPaths' | 'settings' | 'setToastMessage'> & Pick<ReturnType<typeof useDocumentRefreshCallbacks>, 'handlePulledDocumentUpdate' | 'refreshGitHistorySurfaces'>) {
  const { automaticGitEnabled, gitRepoState, gitSurfaces, activeGitRepositoryPaths, settings, handlePulledDocumentUpdate, refreshGitHistorySurfaces, setToastMessage } = options
  const autoSync = useAutoSync({
    enabled: automaticGitEnabled && gitRepoState === 'ready',
    documentRootPath: gitSurfaces.syncRepositoryPath,
    documentRootPaths: activeGitRepositoryPaths,
    intervalMinutes: settings.auto_pull_interval_minutes,
    onDocumentRootUpdated: handlePulledDocumentUpdate,
    onSyncUpdated: refreshGitHistorySurfaces,
    onConflict: (files) => {
      const names = files.map((f) => f.split('/').pop()).join(', ')
      setToastMessage(`Conflict in ${names} — click to resolve`)
    },
    onToast: (msg) => setToastMessage(msg),
  })

  return { autoSync }
}

function useDocumentSyncedEntries(options: Pick<Options, 'setDocumentTabs' | 'visibleEntries'>) {
  const { setDocumentTabs, visibleEntries } = options
  // Keep note entry in sync with fileIndex entries so banners (trash/archive)
  // and read-only state react immediately without reopening the note.
  useEffect(() => {
    setDocumentTabs(prev => {
      let changed = false
      const next = prev.map(tab => {
        const fresh = visibleEntries.find(e => e.path === tab.entry.path)
        if (fresh && shouldReplaceSyncedTabEntry(tab.entry, fresh)) {
          changed = true
          return { ...tab, entry: fresh }
        }
        return tab
      })
      return changed ? next : prev
    })
  }, [visibleEntries, setDocumentTabs])

}

function useDocumentAgentBridge(options: Pick<Options, 'visibleEntries' | 'documentActions' | 'activeEditorDocumentRootPath' | 'fileIndex' | 'handleReplaceActiveTab' | 'documentActiveTabPathRef'> & Pick<ReturnType<typeof useDocumentRefreshCallbacks>, 'removeActiveDocument'> & Pick<ReturnType<typeof useDocumentContentSnapshot>, 'refocusActiveEditor' | 'hasUnsavedChanges'>) {
  const { visibleEntries, documentActions, activeEditorDocumentRootPath, fileIndex, removeActiveDocument, handleReplaceActiveTab, refocusActiveEditor, hasUnsavedChanges, documentActiveTabPathRef } = options
  const { handleGoBack, handleGoForward, canGoBack, canGoForward, entriesByPath } = useAppNavigation({
    entries: visibleEntries,
    activeTabPath: documentActions.activeTabPath,
    onSelectDocument: documentActions.handleSelectDocument,
  })



  const documentChangeBridge = useDocumentChangeBridge({
    entriesByPath,
    documentRootPath: activeEditorDocumentRootPath,
    reloadFileIndex: fileIndex.reloadDocumentRoot,
    reloadFolders: fileIndex.reloadFolders,
    removeActiveDocument: removeActiveDocument,
    replaceActiveTab: handleReplaceActiveTab,
    refocusActiveEditor,
    hasUnsavedChanges,
    shouldRefocusActiveEditor: isActiveElementInsideEditorSurface,
    onSelectDocument: documentActions.handleSelectDocument,
    activeTabPath: documentActions.activeTabPath,
    getActiveTabPath: () => documentActiveTabPathRef.current,
  })
  const handleAiWorkspaceWindowOpenDocument = documentActions.handleNavigateWikilink
  const {
    handleAgentFileCreated: handleAiWorkspaceWindowFileCreated,
    handleAgentFileModified: handleAiWorkspaceWindowFileModified,
    handleAgentFilesChanged: handleAiWorkspaceWindowFilesChanged,
  } = documentChangeBridge
  useAiWorkspaceWindowBridgeEvents({
    onFileCreated: handleAiWorkspaceWindowFileCreated,
    onFileModified: handleAiWorkspaceWindowFileModified,
    onOpenDocument: handleAiWorkspaceWindowOpenDocument,
    onDocumentFilesChanged: handleAiWorkspaceWindowFilesChanged,
  })


  return { documentChangeBridge, entriesByPath, canGoBack, canGoForward, handleGoBack, handleGoForward }
}
