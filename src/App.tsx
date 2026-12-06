import { pickDraftDestination, confirmDraftReplacement, chooseDraftClose } from './lib/draftSaveDialogs'
import { invoke } from '@tauri-apps/api/core'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import './App.css'
import { DocumentApplicationSurface } from './app/DocumentApplicationSurface'
import { useDocumentCommands } from './app/useDocumentCommands'
import { useDocumentExternalChanges } from './app/useDocumentExternalChanges'
import { useDocumentFileOperations } from './app/useDocumentFileOperations'
import { useDocumentGitWorkflows } from './app/useDocumentGitWorkflows'
import { useDocumentNavigationContext } from './app/useDocumentNavigation'
import { AiWorkspaceWindowApp } from './components/LazyAppSurfaces'
import { SETTINGS_SECTION_IDS } from './components/settingsSectionIds'
import { useConflictResolver } from './hooks/useConflictResolver'
import { useDocumentExit } from './hooks/useDocumentExit'
import { useDocumentFileAccess } from './hooks/useDocumentFileAccess'
import { useDocumentFiles } from './hooks/useDocumentFiles'
import { useDocumentSession } from './hooks/useDocumentSession'
import { useMcpSetupDialogController } from './hooks/useMcpSetupDialogController'
import { useDocumentActions } from './hooks/useDocumentActions'
import { useDraftWorkspace, type DraftWorkspace } from './hooks/useDraftWorkspace'
import { useDraftDocumentActions } from './hooks/useDraftDocumentActions'
import { useSystemDocumentOpen } from './hooks/useSystemDocumentOpen'
import { useDocumentRootOpenedTelemetry } from './hooks/useDocumentRootOpenedTelemetry'
import { useDocumentRenameDetection } from './hooks/useDocumentRenameDetection'
import { resolveAiTargetReadiness } from './lib/aiTargets'
import { preloadEditor } from './lib/editorModule'
import { translate } from './lib/i18n'
import { isTauri, mockInvoke } from './mock-tauri/index'
import type { FileEntry } from './types'
import { pickDocument, pickDocumentDestination } from './utils/documentDialogs'
import { documentDirectory } from './utils/documentDirectory'
import { documentSessionEntries } from './utils/documentSessionEntries'
import { persistEditorStateBeforeMutation } from './utils/editorMutationFlush'
import { getDocumentWindowParams, isAiWorkspaceWindow, isDocumentWindow, type DocumentWindowParams } from './utils/windowMode'
import { documentRootPathForEntry, workspaceIdentityFromDocumentRoot } from './utils/workspaces'

// Type declarations for mock content storage and test overrides
declare global {
  interface Window {
    __mockContent?: Record<string, string>
    __mockHandlers?: Record<string, (args?: unknown) => unknown>
  }
}


/** Wraps useEditorSave to also keep outgoingLinks in sync on save and on content change. */
function App() {
  const documentWindowParams = useMemo(() => isDocumentWindow() ? getDocumentWindowParams() : null, [])
  const aiWorkspaceWindow = useMemo(() => isAiWorkspaceWindow(), [])

  if (aiWorkspaceWindow) return <AiWorkspaceWindowApp />

  return <MainApp documentWindowParams={documentWindowParams} />
}

function MainApp({ documentWindowParams }: { documentWindowParams: DocumentWindowParams | null }) {
  const draftWorkspaceRef = useRef<DraftWorkspace | null>(null)
  const { pendingDocumentListPdfExportPath, setPendingDocumentListPdfExportPath, handleSetSelection, layout, visibleDocumentsRef, multiSelectionCommandRef, toastMessage, setToastMessage, gitHistoryRefreshKey, setGitHistoryRefreshKey, dialogs, closeAIChat, showFeedback, openFeedback, closeFeedback, openDocs, networkStatus, settings, settingsLoaded, saveSettings, aiFeaturesEnabled, documentBoundaryRef, folderNavigation, selectedDocumentRootPath, onboarding, aiAgentsStatus, aiAgentsOnboarding, resolvedPath, aiWorkspaceWindowContext, settingsInitialSectionId, setSettingsInitialSectionId, effectiveShowAIChat, handleOpenAiSettings, handleToggleAiWorkspace, lastAiWorkspaceConversationId, handleActiveAiWorkspaceConversationChange, lastAiWorkspaceTarget, handleActiveAiWorkspaceTargetChange, documentRoots, indexedDocumentRoots, scopedDocumentRootPath, inspectorDocumentRoots, multipleDocumentRootsEnabled, writableDocumentRootPaths, documentRootOrder, documentRootPreferences, updateConfig, gitFeaturesEnabled, automaticGitEnabled, dismissGitSetupDialog, gitRepoState, handleInitGitRepo, neverForDocumentRootGitSetupDialog, openGitSetupDialog, shouldShowGitSetupDialog, fileIndex, gitRepositories, activeGitRepositoryPaths, gitSurfaces, watchedDocumentRootPaths, visibleEntries, runtimeMissingDocumentRootPath, markRecentDocumentWrite, filterExternalDocumentPaths, aiGuidanceStatus, refreshAiGuidance, effectiveSelection, isChangesSelection, aiAgentPreferences, allDocumentsFileVisibility, appLocale, dateDisplayFormat, documentThemeMode, handleSetThemeMode, handleSetUiLanguage, handleToggleThemeMode, selectedUiLanguage, systemLocale, fileActions } = useDocumentNavigationContext(documentWindowParams)
  const quickPromptTarget = useMemo(() => lastAiWorkspaceTarget ?? aiAgentPreferences.defaultAiTarget, [lastAiWorkspaceTarget, aiAgentPreferences.defaultAiTarget])
  const quickPromptTargetReady = resolveAiTargetReadiness(quickPromptTarget, aiAgentsStatus, {
    tauri: isTauri(),
  }).canQueuePrompt

  useDocumentRootOpenedTelemetry({
    entryCount: fileIndex.entries.length,
    gitRepoState,
    resolvedPath,
  })
  const mcpSetupDialog = useMcpSetupDialogController(resolvedPath, setToastMessage, appLocale)
  const loadDefaultDocumentRootModifiedFiles = fileIndex.loadModifiedFiles
  const loadAllGitModifiedFiles = gitSurfaces.loadAllModifiedFiles
  const loadModifiedFilesForRepository = gitSurfaces.loadModifiedFilesForRepository
  const refreshAllGitRemoteStatuses = gitSurfaces.refreshAllRemoteStatuses
  const refreshRemoteStatusForRepository = gitSurfaces.refreshRemoteStatusForRepository
  const refreshGitRemoteStatus = useCallback(
    () => refreshRemoteStatusForRepository(resolvedPath),
    [refreshRemoteStatusForRepository, resolvedPath],
  )
  const refreshGitModifiedFiles = useCallback(async () => {
    if (!automaticGitEnabled) return
    await Promise.all([
      loadDefaultDocumentRootModifiedFiles(),
      loadAllGitModifiedFiles({ includeStats: isChangesSelection }),
    ])
  }, [automaticGitEnabled, isChangesSelection, loadAllGitModifiedFiles, loadDefaultDocumentRootModifiedFiles])
  const refreshDocumentGitChanges = refreshGitModifiedFiles

  useEffect(() => {
    if (!automaticGitEnabled) return
    if (gitRepoState !== 'ready') return
    void refreshDocumentGitChanges()
    void refreshGitRemoteStatus()
    void refreshAllGitRemoteStatuses()
  }, [automaticGitEnabled, gitRepoState, refreshDocumentGitChanges, refreshAllGitRemoteStatuses, refreshGitRemoteStatus])

  const handleOpenSettings = useCallback(() => {
    setSettingsInitialSectionId(null)
    dialogs.openSettings()
  }, [dialogs, setSettingsInitialSectionId])

  const handleOpenDocumentRootSettings = useCallback(() => {
    setSettingsInitialSectionId(SETTINGS_SECTION_IDS.workspaces)
    dialogs.openSettings()
  }, [dialogs, setSettingsInitialSectionId])

  const {
    detectedRenames,
    handleUpdateWikilinks,
    handleDismissRenames,
  } = useDocumentRenameDetection({
    reloadFileIndex: fileIndex.reloadDocumentRoot,
    setToastMessage,
    documentRootPath: resolvedPath,
  })

  const conflictResolver = useConflictResolver({
    locale: appLocale,
    documentRootPath: resolvedPath,
    onResolved: () => {
      dialogs.closeConflictResolver()
      autoSync.resumePull()
      fileIndex.reloadDocumentRoot()
      autoSync.triggerSync()
    },
    onToast: (msg) => setToastMessage(msg),
    onOpenFile: (relativePath) => conflictFlow.openConflictFileRef.current(relativePath),
  })
  const flushPendingEditorContentRef = useRef<((path: string) => void) | null>(null)
  const flushPendingRawContentRef = useRef<((path: string) => void) | null>(null)
  const appSaveFlushBeforeActionRef = useRef<((path: string) => Promise<unknown>) | null>(null)
  const appSavePendingForPathRef = useRef<((path: string) => Promise<unknown>) | null>(null)
  const flushEditorStateBeforeAction = useCallback(async (path: string) => {
    flushPendingEditorContentRef.current?.(path)
    flushPendingRawContentRef.current?.(path)
    await appSaveFlushBeforeActionRef.current?.(path)
  }, [])
  const flushEditorStateBeforeMutation = useCallback(
    (path: string) => persistEditorStateBeforeMutation({
      path,
      flushPendingEditorContent: flushPendingEditorContentRef.current,
      flushPendingRawContent: flushPendingRawContentRef.current,
      savePendingForPath: appSavePendingForPathRef.current,
    }),
    [],
  )
  const handleCreatedDocumentEntryPersisting = useCallback((path: string) => {
    markRecentDocumentWrite(path)
    fileIndex.addPendingSave(path)
  }, [markRecentDocumentWrite, fileIndex])
  const handleCreatedDocumentEntryPersisted = useCallback((path: string) => {
    markRecentDocumentWrite(path)
    void refreshGitModifiedFiles()
    if (onboarding.state.status !== 'ready') onboarding.handleDismiss()
    const workspace = draftWorkspaceRef.current
    if (workspace?.active) void workspace.flush().then(() => workspace.select(null)).catch(workspace.report)
  }, [markRecentDocumentWrite, refreshGitModifiedFiles, onboarding])
  const handleDocumentRootUnavailable = useCallback(() => {
    if (!documentWindowParams && resolvedPath) fileIndex.markDocumentRootUnavailable(resolvedPath)
  }, [documentWindowParams, resolvedPath, fileIndex])

  const { activeTabPathRef: documentActiveTabPathRef, ...fileDocumentActions } = useDocumentActions({
    locale: appLocale,
    retainOpenTabs: true,
    addEntry: fileIndex.addEntry,
    removeEntry: fileIndex.removeEntry,
    entries: visibleEntries,
    flushBeforeDocumentSwitch: flushEditorStateBeforeAction,
    flushBeforeDocumentMutation: flushEditorStateBeforeMutation,
    reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    setToastMessage,
    updateEntry: fileIndex.updateEntry,
    documentRootPath: resolvedPath,
    preferredCreationRootPath: resolvedPath,
    documentRoots: indexedDocumentRoots ?? [],
    addPendingSave: handleCreatedDocumentEntryPersisting,
    removePendingSave: fileIndex.removePendingSave,
    trackUnsaved: fileIndex.trackUnsaved,
    clearUnsaved: fileIndex.clearUnsaved,
    unsavedPaths: fileIndex.unsavedPaths,
    markContentPending: (path, content) => appSave.contentChangeRef.current(path, content),
    onNewDocumentPersisted: handleCreatedDocumentEntryPersisted,
    onDocumentRootUnavailable: handleDocumentRootUnavailable,
    onTypeStateChanged: async () => { await fileIndex.reloadDocumentRoot() },
    replaceEntry: fileIndex.replaceEntry,
    onInternalDocumentWrite: markRecentDocumentWrite,
    onFrontmatterPersisted: refreshGitModifiedFiles,
    onPathRenamed: (oldPath, newPath) => appSave.trackRenamedPath(oldPath, newPath),
    onOpenExternalFile: fileActions.openExternalFile,
  })
  const draftWorkspace = useDraftWorkspace({
    enabled: settingsLoaded,
    restoreDrafts: !documentWindowParams,
    suggestedDirectory: resolvedPath,
    pickSave: (document, hint) => pickDraftDestination(document, appLocale, hint),
    confirmReplace: path => confirmDraftReplacement(path, appLocale),
    chooseClose: document => chooseDraftClose(document, appLocale),
    onSaved: async entry => {
      await documentAccess.authorizeFile(entry.path)
      fileDocumentActions.removeTab(entry.path)
      fileIndex.addEntry(entry)
      markRecentDocumentWrite(entry.path)
      if (onboarding.state.status !== 'ready') onboarding.handleDismiss()
    },
    beforeCreate: async () => {
      for (const tab of fileDocumentActions.tabs) await flushEditorStateBeforeAction(tab.entry.path)
    },
    report: error => setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) })),
  })
  useLayoutEffect(() => { draftWorkspaceRef.current = draftWorkspace }, [draftWorkspace])
  const documentActions = useDraftDocumentActions(fileDocumentActions, draftWorkspace)
  const openSavedDocument = async (entry: FileEntry) => {
    await draftWorkspace.flush()
    draftWorkspace.select(null)
    await fileDocumentActions.handleSelectDocument(entry)
  }
  const {
    handleSelectDocument,
    handleReplaceActiveTab,
    openTabWithContent,
    setTabs: setDocumentTabs,
  } = documentActions
  const { tabs: documentTabs, closeAllTabs: closeDocumentTabs, removeTab: removeDocumentTab } = documentActions
  const documentActiveTabPath = documentActions.activeTabPath
  const activeEditorDocumentRootPath = useMemo(() => {
    const entry = documentTabs.find(tab => tab.entry.path === documentActiveTabPath)?.entry
    return entry ? documentRootPathForEntry(entry, documentWindowParams?.documentRootPath ?? resolvedPath) : resolvedPath
  }, [documentTabs, documentActiveTabPath, documentWindowParams?.documentRootPath, resolvedPath])
  useEffect(() => {
    documentBoundaryRef.current = {
      save: async () => { for (const tab of documentTabs) await flushEditorStateBeforeAction(tab.entry.path) },
      close: closeDocumentTabs,
      report: error => setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) })),
    }
  }, [documentTabs, closeDocumentTabs, flushEditorStateBeforeAction, appLocale, documentBoundaryRef, setToastMessage])
  const exiting = useDocumentExit(async () => {
    await draftWorkspace.flush()
    for (const tab of documentActions.tabs) await flushEditorStateBeforeAction(tab.entry.path)
  }, error => setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) })), fileIndex.unsavedPaths.size > 0 || draftWorkspace.pending || draftWorkspace.documents.some(document => document.kind === 'draft' && !!document.content.trim()), { prepare: draftWorkspace.prepareExit, commit: draftWorkspace.commitExit, cancel: draftWorkspace.cancelExit })
  const documentAccess = useDocumentFileAccess(documentWindowParams?.filePath)
  const documentFiles = useDocumentFiles({
    roots: documentRoots.paths,
    scope: selectedDocumentRootPath ? resolvedPath : '',
    activePath: draftWorkspace.active?.kind === 'file' ? draftWorkspace.active.entry.path : documentActions.activeTabPath,
    pickOpen: () => pickDocument(appLocale),
    pickSave: path => pickDocumentDestination(path, appLocale),
    saveAll: async () => { await draftWorkspace.flush(); for (const tab of documentActions.tabs) await flushEditorStateBeforeAction(tab.entry.path) },
    authorizeFile: documentAccess.authorizeFile,
    read: (path, documentRootPath) => isTauri() ? invoke<string>('read_document_source', { path, documentRootPath: documentRootPath }) : mockInvoke<string>('read_document_source', { path, documentRootPath: documentRootPath }),
    write: (path, content, documentRootPath) => isTauri() ? invoke('save_document_source', { path, content, documentRootPath: documentRootPath }) : mockInvoke('save_document_source', { path, content, documentRootPath: documentRootPath }),
    loadEntry: (path, documentRootPath) => isTauri() ? invoke<FileEntry>('read_file_entry', { path, documentRootPath: documentRootPath }) : mockInvoke<FileEntry>('read_file_entry', { path, documentRootPath: documentRootPath }),
    open: async entry => {
      fileIndex.addEntry(entry)
      await documentActions.handleSelectDocument(entry)
      if (onboarding.state.status !== 'ready') onboarding.handleDismiss()
    },
    reportError: error => setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) })),
  })
  const loadDocumentEntry = async (path: string): Promise<FileEntry | null> => {
    const canonical = await documentAccess.authorizeFile(path)
    const root = documentDirectory(canonical, documentRoots.paths)
    const args = { path: canonical, documentRootPath: root }
    const entry = isTauri() ? await invoke<FileEntry>('read_file_entry', args) : await mockInvoke<FileEntry>('read_file_entry', args)
    return { ...entry, workspace: workspaceIdentityFromDocumentRoot({ path: root, label: root.split('/').pop() ?? root }) }
  }
  const documentSessionRestored = useDocumentSession({
    preloadEditor: () => { void preloadEditor().catch(error => console.warn('Editor preload failed:', error)) },
    resolveEntry: loadDocumentEntry,
    scope: resolvedPath || 'standalone',
    tabs: [...documentActions.tabs, ...draftWorkspace.documents.flatMap(document => document.kind === 'file' ? [{ entry: document.entry, content: document.content }] : [])],
    activeTabPath: draftWorkspace.active?.kind === 'file' ? draftWorkspace.active.entry.path : documentActiveTabPath,
    enabled: !documentWindowParams && !documentFiles.openingFile,
    entries: visibleEntries,
    isDocumentIndexLoading: !folderNavigation.loaded || fileIndex.isLoading,
    restoreTabs: async paths => {
      const authorized = await Promise.all(paths.map(path => documentAccess.authorizeFile(path).catch(() => null)))
      documentActions.restoreTabEntries(documentSessionEntries(authorized.filter((path): path is string => path !== null), documentRoots.paths, visibleEntries))
    },
    openDocument: async entry => {
      await fileDocumentActions.handleSelectDocument(entry)
      if (onboarding.state.status !== 'ready') onboarding.handleDismiss()
    },
  })
  useSystemDocumentOpen({
    enabled: !documentWindowParams && !isAiWorkspaceWindow(),
    ready: documentSessionRestored && folderNavigation.loaded,
    openPath: documentFiles.openPath,
    reportError: error => setToastMessage(translate(appLocale, 'save.error.failed', { error: String(error) })),
  })
  const { autoSync, conflictFlow, documentChangeBridge, handlePulledDocumentUpdate, entriesByPath, canGoBack, canGoForward, handleGoBack, handleGoForward } = useDocumentExternalChanges({ appLocale, documentFiles: documentAccess.files, documentActions, resolvedPath, handleSelectDocument, documentWindowParams, openTabWithContent, setToastMessage, documentActiveTabPathRef, removeDocumentTab, documentActiveTabPath, fileIndex, handleReplaceActiveTab, refreshGitModifiedFiles, setGitHistoryRefreshKey, visibleEntries, watchedDocumentRootPaths, filterExternalDocumentPaths, automaticGitEnabled, gitRepoState, gitSurfaces, activeGitRepositoryPaths, settings, setDocumentTabs, activeEditorDocumentRootPath, scopedDocumentRootPath, conflictResolver, dialogs })
  const { appSave, folderActions, handleOpenInNewWindow, handleDocumentFilenameRename, handleCreateFolder, aiActivity, handleOpenEntryInNewWindow, handleUpdateAllDocumentsDocumentListProperties } = useDocumentFileOperations({ retargetDocumentFile: documentAccess.retargetFile, writableDocumentFiles: documentAccess.files, fileIndex, documentActions, setToastMessage, refreshGitModifiedFiles, resolvedPath, writableDocumentRootPaths, markRecentDocumentWrite, appLocale, appSaveFlushBeforeActionRef, appSavePendingForPathRef, documentTabs, flushEditorStateBeforeAction, effectiveSelection, handleSetSelection, documentChangeBridge, handlePulledDocumentUpdate, updateConfig, documentRootPreferences, documentActiveTabPathRef })
  const { activeDeletedFile, handleDiscardFile, hasGitRepository, gitModifiedCount, activeDocumentModified, deleteActions, handleCommitPush, commitFlow, handlePullSelectedRepository, handlePullRepository, selectedChangesModifiedFiles, handlePulseOpenDocument, handleReplaceActiveTabWithQueuedDiff, handleOpenDeletedDocument, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled, gitHistory, handleTrackedContentChange, handleTrackedSave, handlePullAndPushSelectedRepository, commitModifiedFiles, suggestedCommitMessage } = useDocumentGitWorkflows({ gitSurfaces, fileIndex, resolvedPath, gitFeaturesEnabled, documentActions, effectiveSelection, entriesByPath, loadModifiedFilesForRepository, setToastMessage, visibleEntries, aiFeaturesEnabled, settings, quickPromptTarget, quickPromptTargetReady, appSave, refreshGitModifiedFiles, refreshRemoteStatusForRepository, autoSync, automaticGitEnabled, activeGitRepositoryPaths, appLocale, gitRepoState, isChangesSelection, flushPendingEditorContentRef, flushPendingRawContentRef, layout, effectiveShowAIChat, gitHistoryRefreshKey })
  const { activeTab, restoreAiGuidance, isStartupLoading, shouldShowStartupScreen, menuRenameEntry, setMenuRenameEntry, sidebarVisible, documentRetargetingUi, handleCollapseSidebar, isDocumentContentLoading, documentListVisible, handleSetViewMode, handleExportDocumentPdfFromList, documentGitUrls, handleToggleInspector, deepLinks, activeTabEntry, activeDocumentWidth, handleToggleDocumentWidth, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, editorMenuCommandRef, setEditorMenuState, turnCurrentBlockIntoRef, findInDocumentRef, diffToggleRef, updateStatus, updateActions, zoom, buildNumber, handleCheckForUpdates, commands } = useDocumentCommands({ openSavedDocument, draftWorkspace, layout, documentWindowParams, settings, setToastMessage, appLocale, resolvedPath, fileIndex, refreshAiGuidance, documentActions, activeDeletedFile, visibleEntries, effectiveSelection, handleSetSelection, folderNavigation, handleDiscardFile, saveSettings, setPendingDocumentListPdfExportPath, pendingDocumentListPdfExportPath, aiAgentsOnboarding, onboarding, runtimeMissingDocumentRootPath, settingsLoaded, mcpSetupDialog, gitSurfaces, activeEditorDocumentRootPath, aiFeaturesEnabled, dialogs, aiAgentsStatus, aiGuidanceStatus, aiAgentPreferences, documentFiles, effectiveShowAIChat, gitFeaturesEnabled, hasGitRepository, canGoBack, canGoForward, documentActiveTabPathRef, visibleDocumentsRef, multiSelectionCommandRef, gitModifiedCount, activeDocumentModified, appSave, handleOpenSettings, openFeedback, deleteActions, handleCommitPush, commitFlow, gitRepositories, openGitSetupDialog, handlePullSelectedRepository, handlePullRepository, conflictFlow, folderActions, fileActions, handleGoBack, handleGoForward, systemLocale, selectedUiLanguage, handleSetUiLanguage, handleSetThemeMode, handleOpenInNewWindow })
  return <div inert={exiting} style={{ display: 'contents' }}><DocumentApplicationSurface draftWorkspace={draftWorkspace} completeDraftRecovery={appSave.completeDraftRecovery} {...{ documentAccess, settingsLoaded, aiFeaturesEnabled, activeTab, allDocumentsFileVisibility, aiWorkspaceWindowContext, effectiveSelection, visibleEntries, documentActions, fileIndex, saveSettings, settings, lastAiWorkspaceConversationId, restoreAiGuidance, effectiveShowAIChat, aiAgentsStatus, aiAgentPreferences, handleActiveAiWorkspaceConversationChange, handleActiveAiWorkspaceTargetChange, closeAIChat, handleOpenAiSettings, setToastMessage, documentChangeBridge, aiGuidanceStatus, activeEditorDocumentRootPath, appLocale, isStartupLoading, shouldShowStartupScreen, documentFiles, aiAgentsOnboarding, networkStatus, documentWindowParams, onboarding, runtimeMissingDocumentRootPath, mcpSetupDialog, toastMessage, folderNavigation, isChangesSelection, selectedChangesModifiedFiles, gitSurfaces, dateDisplayFormat, menuRenameEntry, setMenuRenameEntry, handleDocumentFilenameRename, sidebarVisible, layout, deleteActions, fileActions, handleSetSelection, resolvedPath, handleCreateFolder, folderActions, documentRetargetingUi, handleCollapseSidebar, handleGoBack, handleGoForward, canGoBack, canGoForward, isDocumentContentLoading, documentRootOrder, documentListVisible, aiActivity, handlePulseOpenDocument, gitHistoryRefreshKey, handleSetViewMode, gitRepositories, handleReplaceActiveTabWithQueuedDiff, handleOpenEntryInNewWindow, handleExportDocumentPdfFromList, documentGitUrls, handleDiscardFile, handleOpenDeletedDocument, documentRootPreferences, handleUpdateAllDocumentsDocumentListProperties, visibleDocumentsRef, multiSelectionCommandRef, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled, handleToggleInspector, gitHistory, activeDeletedFile, handleToggleAiWorkspace, writableDocumentRootPaths, deepLinks, activeTabEntry, handleTrackedContentChange, handleTrackedSave, activeDocumentWidth, handleToggleDocumentWidth, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, editorMenuCommandRef, setEditorMenuState, turnCurrentBlockIntoRef, findInDocumentRef, diffToggleRef, inspectorDocumentRoots, conflictFlow, flushPendingEditorContentRef, flushPendingRawContentRef, updateStatus, updateActions, detectedRenames, handleUpdateWikilinks, handleDismissRenames, gitModifiedCount, multipleDocumentRootsEnabled, handleOpenSettings, handleOpenDocumentRootSettings, openFeedback, openDocs, dialogs, handleCommitPush, commitFlow, gitFeaturesEnabled, openGitSetupDialog, hasGitRepository, autoSync, handlePullSelectedRepository, handlePullAndPushSelectedRepository, zoom, documentThemeMode, handleToggleThemeMode, buildNumber, handleCheckForUpdates, shouldShowGitSetupDialog, handleInitGitRepo, dismissGitSetupDialog, neverForDocumentRootGitSetupDialog, commands, quickPromptTargetReady, quickPromptTarget, documentRoots, loadDocumentEntry, commitModifiedFiles, suggestedCommitMessage, conflictResolver, settingsInitialSectionId, systemLocale, gitRepoState, showFeedback, closeFeedback }} /></div>

}

export default App
