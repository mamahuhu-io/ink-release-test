import { translate } from '../lib/i18n'
import type { RefObject } from 'react'
import type { Tab } from '../hooks/useTabManagement'
import { invoke } from '@tauri-apps/api/core'
import { useCallback, useEffect } from 'react'
import { useAiActivity } from '../hooks/useAiActivity'
import { useAppSave } from '../hooks/useAppSave'
import { useFolderActions } from '../hooks/useFolderActions'
import type { useDocumentActions } from '../hooks/useDocumentActions'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { openDocumentInNewWindow } from '../utils/openDocumentWindow'
import { documentRootPathForEntry } from '../utils/workspaces'
import type { useDocumentExternalChanges } from './useDocumentExternalChanges'
import type { useDocumentNavigationContext } from './useDocumentNavigation'

type Options = Pick<ReturnType<typeof useDocumentNavigationContext>, 'fileIndex' | 'setToastMessage' | 'resolvedPath' | 'writableDocumentRootPaths' | 'markRecentDocumentWrite' | 'appLocale' | 'effectiveSelection' | 'handleSetSelection' | 'updateConfig' | 'documentRootPreferences'> &
Pick<ReturnType<typeof useDocumentExternalChanges>, 'documentChangeBridge' | 'handlePulledDocumentUpdate'> &
{
  documentActions: Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  refreshGitModifiedFiles: () => Promise<void>
  appSaveFlushBeforeActionRef: RefObject<((path: string) => Promise<unknown>) | null>
  appSavePendingForPathRef: RefObject<((path: string) => Promise<unknown>) | null>
  writableDocumentFiles: readonly string[]
  retargetDocumentFile: (oldPath: string, newPath: string) => void
  documentTabs: Tab[]
  flushEditorStateBeforeAction: (path: string) => Promise<void>
  documentActiveTabPathRef: RefObject<string | null>
}

export function useDocumentFileOperations(options: Options) {
  const { fileIndex, documentActions, setToastMessage, refreshGitModifiedFiles, resolvedPath, writableDocumentRootPaths, writableDocumentFiles, retargetDocumentFile, markRecentDocumentWrite, appLocale, appSaveFlushBeforeActionRef, appSavePendingForPathRef, documentTabs, flushEditorStateBeforeAction, effectiveSelection, handleSetSelection, documentChangeBridge, handlePulledDocumentUpdate, updateConfig, documentRootPreferences, documentActiveTabPathRef } = options
  const { appSave } = useDocumentSaveCoordinator({ fileIndex, documentActions, setToastMessage, refreshGitModifiedFiles, resolvedPath, writableDocumentRootPaths, writableDocumentFiles, retargetDocumentFile, markRecentDocumentWrite, appLocale, appSaveFlushBeforeActionRef, appSavePendingForPathRef })
  const { handleFilenameRename: renameDocumentFilename } = appSave
  const handleDocumentFilenameRename = useCallback(async (path: string, stem: string) => {
    // Rename reloads linked open documents; persist every buffer before that reload.
    for (const tab of documentTabs) await flushEditorStateBeforeAction(tab.entry.path)
    return renameDocumentFilename(path, stem)
  }, [documentTabs, flushEditorStateBeforeAction, renameDocumentFilename])

  const aiActivity = useAiActivity({
    onOpenDocument: documentChangeBridge.openDocumentByPath,
    onOpenTab: documentChangeBridge.openDocumentByPath,
    onDocumentFilesChanged: (path) => { void handlePulledDocumentUpdate(path ? [path] : [], resolvedPath) },
  })

  const handleUpdateAllDocumentsDocumentListProperties = useCallback((value: string[] | null) => {
    updateConfig('allNotes', {
      ...(documentRootPreferences.allNotes ?? { documentListProperties: null }),
      documentListProperties: value && value.length > 0 ? value : null,
    })
  }, [updateConfig, documentRootPreferences.allNotes])

  const handleCreateFolder = useCallback(async (
    name: string,
    parent?: { path: string; rootPath?: string },
  ) => {
    try {
      const documentRootPath = parent?.rootPath?.trim() ? parent.rootPath : resolvedPath
      const parentPath = parent?.path || null
      const args = { documentRootPath, folderName: name, parentPath }
      if (isTauri()) {
        await invoke('create_folder', args)
      } else {
        await mockInvoke('create_folder', args)
      }
      await fileIndex.reloadFolders()
      setToastMessage(translate(appLocale, 'folder.create.success', { name }))
      return true
    } catch (e) {
      setToastMessage(translate(appLocale, 'folder.create.failed', { error: String(e) }))
      return false
    }
  }, [appLocale, resolvedPath, setToastMessage, fileIndex])

  const folderActions = useFolderActions({
    locale: appLocale,
    onFolderDeleted: folderPath => {
      const prefix = `${resolvedPath}/${folderPath}/`
      for (const tab of documentActions.tabs) if (tab.entry.path.startsWith(prefix)) documentActions.removeTab(tab.entry.path)
    },
    documentRootPath: resolvedPath,
    selection: effectiveSelection,
    setSelection: handleSetSelection,
    setTabs: documentActions.setTabs,
    activeTabPathRef: documentActiveTabPathRef,
    handleSwitchTab: documentActions.handleSwitchTab,
    closeAllTabs: documentActions.closeAllTabs,
    reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    reloadFolders: fileIndex.reloadFolders,
    setToastMessage,
  })
  const handleOpenInNewWindow = useCallback(() => {
    const activeTab = documentActions.tabs.find(t => t.entry.path === documentActions.activeTabPath)
    if (activeTab) {
      openDocumentInNewWindow(
        activeTab.entry.path,
        documentRootPathForEntry(activeTab.entry, resolvedPath),
        activeTab.entry.title,
      )
    }
  }, [documentActions.tabs, documentActions.activeTabPath, resolvedPath])

  const handleOpenEntryInNewWindow = useCallback((entry: Pick<FileEntry, 'path' | 'title' | 'workspace'>) => {
    openDocumentInNewWindow(entry.path, documentRootPathForEntry(entry, resolvedPath), entry.title)
  }, [resolvedPath])


  return { appSave, folderActions, handleOpenInNewWindow, handleDocumentFilenameRename, handleCreateFolder, aiActivity, handleOpenEntryInNewWindow, handleUpdateAllDocumentsDocumentListProperties }
}

function useDocumentSaveCoordinator(options: Pick<Options, 'fileIndex' | 'documentActions' | 'setToastMessage' | 'refreshGitModifiedFiles' | 'resolvedPath' | 'writableDocumentRootPaths' | 'writableDocumentFiles' | 'retargetDocumentFile' | 'markRecentDocumentWrite' | 'appLocale' | 'appSaveFlushBeforeActionRef' | 'appSavePendingForPathRef'>) {
  const { fileIndex, documentActions, setToastMessage, refreshGitModifiedFiles, resolvedPath, writableDocumentRootPaths, writableDocumentFiles, retargetDocumentFile, markRecentDocumentWrite, appLocale, appSaveFlushBeforeActionRef, appSavePendingForPathRef } = options
  const appSave = useAppSave({
    updateEntry: fileIndex.updateEntry, setTabs: documentActions.setTabs, handleSwitchTab: documentActions.handleSwitchTab, setToastMessage,
    loadModifiedFiles: refreshGitModifiedFiles, reloadViews: async () => { await fileIndex.reloadViews() },
    trackUnsaved: fileIndex.trackUnsaved, clearUnsaved: fileIndex.clearUnsaved, unsavedPaths: fileIndex.unsavedPaths,
    tabs: documentActions.tabs, activeTabPath: documentActions.activeTabPath,
    handleRenameDocument: documentActions.handleRenameDocument, handleRenameFilename: documentActions.handleRenameFilename,
    replaceEntry: (oldPath, newEntry) => {
      retargetDocumentFile(oldPath, newEntry.path)
      fileIndex.replaceEntry(oldPath, newEntry)
    }, resolvedPath,
    writableDocumentRootPaths, writableDocumentFiles,
    onInternalDocumentWrite: markRecentDocumentWrite,
    locale: appLocale,
  })
  useEffect(() => {
    appSaveFlushBeforeActionRef.current = appSave.flushBeforeAction
    appSavePendingForPathRef.current = appSave.savePendingForPath
  }, [appSave.flushBeforeAction, appSave.savePendingForPath, appSaveFlushBeforeActionRef, appSavePendingForPathRef])


  return { appSave }
}
