import { useManagedFileCommands } from '../hooks/useManagedFileCommands'
import type { RefObject } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { EditorMenuState } from '../hooks/documentMenuState'
import { useAppCommandAiActions } from '../hooks/useAppCommandAiActions'
import { useAppCommands } from '../hooks/useAppCommands'
import { useAppWindowControls } from '../hooks/useAppWindowControls'
import { useDeepLinks } from '../hooks/useDeepLinks'
import type { useDocumentFiles } from '../hooks/useDocumentFiles'
import type { useMcpSetupDialogController } from '../hooks/useMcpSetupDialogController'
import type { useDocumentActions } from '../hooks/useDocumentActions'
import { useDocumentGitUrls } from '../hooks/useDocumentGitUrls'
import { useDocumentRetargetingUi } from '../hooks/useDocumentRetargetingUi'
import { useDocumentWidthMode } from '../hooks/useDocumentWidthMode'
import { useStartupScreenState } from '../hooks/useStartupScreenState'
import { useStartupStateMilestones } from '../hooks/useStartupStateMilestones'
import { restartApp, useUpdater } from '../hooks/useUpdater'
import { areAutomaticUpdateChecksEnabled } from '../lib/automaticUpdateChecks'
import { translate } from '../lib/i18n'
import { normalizeReleaseChannel } from '../lib/releaseChannel'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import documentEdition from '../shared/documentEdition.json'
import type { FileEntry } from '../types'
import { runNativeTextHistoryCommand } from '../utils/appOrchestration'
import { entrySupportsPreviewSourceToggle } from '../utils/filePreview'
import { requestPlainTextPaste } from '../utils/plainTextPaste'
import type { RichEditorBlockTypeDefinition } from '../utils/richEditorBlockTypes'
import { isMarkdownEntry } from '../utils/typeDefinitions'
import type { DocumentWindowParams } from '../utils/windowMode'
import type { useDocumentExternalChanges } from './useDocumentExternalChanges'
import type { useDocumentFileOperations } from './useDocumentFileOperations'
import type { useDocumentGitWorkflows } from './useDocumentGitWorkflows'
import type { useDocumentNavigationContext } from './useDocumentNavigation'

type Options = Pick<ReturnType<typeof useDocumentNavigationContext>, 'layout' | 'settings' | 'setToastMessage' | 'appLocale' | 'resolvedPath' | 'fileIndex' | 'refreshAiGuidance' | 'visibleEntries' | 'effectiveSelection' | 'handleSetSelection' | 'folderNavigation' | 'saveSettings' | 'setPendingDocumentListPdfExportPath' | 'pendingDocumentListPdfExportPath' | 'aiAgentsOnboarding' | 'onboarding' | 'runtimeMissingDocumentRootPath' | 'settingsLoaded' | 'gitSurfaces' | 'aiFeaturesEnabled' | 'dialogs' | 'aiAgentsStatus' | 'aiGuidanceStatus' | 'aiAgentPreferences' | 'effectiveShowAIChat' | 'gitFeaturesEnabled' | 'visibleDocumentsRef' | 'multiSelectionCommandRef' | 'openFeedback' | 'gitRepositories' | 'openGitSetupDialog' | 'fileActions' | 'systemLocale' | 'selectedUiLanguage' | 'handleSetUiLanguage' | 'handleSetThemeMode'> &
Pick<ReturnType<typeof useDocumentGitWorkflows>, 'activeDeletedFile' | 'handleDiscardFile' | 'hasGitRepository' | 'gitModifiedCount' | 'activeDocumentModified' | 'deleteActions' | 'handleCommitPush' | 'commitFlow' | 'handlePullSelectedRepository' | 'handlePullRepository'> &
Pick<ReturnType<typeof useDocumentExternalChanges>, 'canGoBack' | 'canGoForward' | 'conflictFlow' | 'handleGoBack' | 'handleGoForward'> &
Pick<ReturnType<typeof useDocumentFileOperations>, 'appSave' | 'folderActions' | 'handleOpenInNewWindow'> &
{
  documentWindowParams: DocumentWindowParams | null
  draftWorkspace?: DraftWorkspace
  openSavedDocument: (entry: FileEntry) => Promise<void>
  documentActions: Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  mcpSetupDialog: ReturnType<typeof useMcpSetupDialogController>
  activeEditorDocumentRootPath: string
  documentFiles: ReturnType<typeof useDocumentFiles>
  documentActiveTabPathRef: RefObject<string | null>
  handleOpenSettings: () => void
}

export function useDocumentCommands(options: Options) {
  const { layout, documentWindowParams, settings, setToastMessage, appLocale, resolvedPath, fileIndex, refreshAiGuidance, documentActions, activeDeletedFile, visibleEntries, effectiveSelection, handleSetSelection, folderNavigation, handleDiscardFile, saveSettings, setPendingDocumentListPdfExportPath, pendingDocumentListPdfExportPath, aiAgentsOnboarding, onboarding, runtimeMissingDocumentRootPath, settingsLoaded, mcpSetupDialog, gitSurfaces, activeEditorDocumentRootPath, aiFeaturesEnabled, dialogs, aiAgentsStatus, aiGuidanceStatus, aiAgentPreferences, documentFiles, effectiveShowAIChat, gitFeaturesEnabled, hasGitRepository, canGoBack, canGoForward, documentActiveTabPathRef, visibleDocumentsRef, multiSelectionCommandRef, gitModifiedCount, activeDocumentModified, appSave, handleOpenSettings, openFeedback, deleteActions, handleCommitPush, commitFlow, gitRepositories, openGitSetupDialog, handlePullSelectedRepository, handlePullRepository, conflictFlow, folderActions, fileActions, handleGoBack, handleGoForward, systemLocale, selectedUiLanguage, handleSetUiLanguage, handleSetThemeMode, handleOpenInNewWindow } = options
  const { diffToggleRef, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, findInDocumentRef, turnCurrentBlockIntoRef, setMenuRenameEntry, editorMenuCommandRef, handleSetViewMode, sidebarVisible, editorMenuState, handleToggleInspector, zoom, menuRenameEntry, handleCollapseSidebar, documentListVisible, setEditorMenuState, buildNumber } = useDocumentMenuState({ layout, documentWindowParams })
  const { status: updateStatus, actions: updateActions } = useUpdater(
    settings.release_channel,
    documentEdition.updatesEnabled && areAutomaticUpdateChecksEnabled(settings),
  )

  const handleCheckForUpdates = useCallback(async () => {
    if (updateStatus.state === 'downloading') {
      setToastMessage('Update is downloading…')
      return
    }
    if (updateStatus.state === 'ready') {
      await restartApp()
      return
    }
    setToastMessage(translate(appLocale, 'update.checking'))
    const result = await updateActions.checkForUpdates()
    if (result.kind === 'up-to-date') {
      const checkedChannel = normalizeReleaseChannel(settings.release_channel)
      setToastMessage(`No newer ${checkedChannel} update is available right now`)
    } else if (result.kind === 'available') {
      setToastMessage(`Ink ${result.displayVersion} is available`)
    } else {
      setToastMessage(result.message)
    }
  }, [appLocale, setToastMessage, settings.release_channel, updateActions, updateStatus.state])

  const restoreAiGuidance = useCallback(async (successToast: string | null = 'Ink AI guidance restored') => {
    if (!resolvedPath) return
    try {
      const tauriInvoke = isTauri() ? invoke : mockInvoke
      await tauriInvoke('restore_ai_guidance', { documentRootPath: resolvedPath })
      await fileIndex.reloadDocumentRoot()
      await refreshAiGuidance()
      if (successToast) setToastMessage(successToast)
    } catch (err) {
      setToastMessage(`Failed to restore Ink AI guidance: ${err}`)
    }
  }, [refreshAiGuidance, resolvedPath, setToastMessage, fileIndex])

  const managed = options.draftWorkspace?.active
  const activeCommandEntry = useMemo(() => {
    if (managed?.kind === 'file') return managed.entry
    if (!documentActions.activeTabPath) return null
    return documentActions.tabs.find((tab) => tab.entry.path === documentActions.activeTabPath)?.entry
      ?? fileIndex.entries.find((entry) => entry.path === documentActions.activeTabPath)
      ?? null
  }, [managed, documentActions.activeTabPath, documentActions.tabs, fileIndex.entries])
  const documentRetargetingUi = useDocumentRetargetingUi({
    activeEntry: activeCommandEntry,
    activeDocumentBlocked: !!activeDeletedFile,
    entries: visibleEntries,
    folders: fileIndex.folders,
    documentRootPath: resolvedPath,
    moveDocumentToFolder: documentActions.handleMoveDocumentToFolder,
  })

  const canToggleRichEditor = !!options.draftWorkspace?.active || !!activeCommandEntry
    && entrySupportsPreviewSourceToggle(activeCommandEntry)
    && !activeDeletedFile
  const toggleDiffCommand = useCallback(() => diffToggleRef.current(), [diffToggleRef])
  const toggleRawEditorCommand = useMemo(
    () => canToggleRichEditor ? () => rawToggleRef.current() : undefined,
    [canToggleRichEditor, rawToggleRef],
  )
  const toggleTableOfContentsCommand = useCallback(() => {
    if (documentActions.activeTabPath) tableOfContentsToggleRef.current()
  }, [documentActions.activeTabPath, tableOfContentsToggleRef])
  const exportDocumentPdfCommand = useCallback(() => {
    pdfExportRef.current?.('app_command')
  }, [pdfExportRef])
  const findInDocumentCommand = useCallback(() => {
    findInDocumentRef.current?.({ replace: false })
  }, [findInDocumentRef])
  const replaceInDocumentCommand = useCallback(() => {
    findInDocumentRef.current?.({ replace: true })
  }, [findInDocumentRef])
  const turnCurrentBlockIntoCommand = useCallback((target: RichEditorBlockTypeDefinition) => {
    turnCurrentBlockIntoRef.current?.(target)
  }, [turnCurrentBlockIntoRef])
  const pastePlainTextCommand = useCallback(() => {
    void requestPlainTextPaste().catch((error) => {
      console.warn('[paste] Failed to paste plain text:', error)
    })
  }, [])
  const removeActiveFolderCommand = useCallback(() => {
    folderNavigation.removeFolder((folderNavigation.selectedRoot ?? ''))
  }, [folderNavigation])
  const restoreAiGuidanceCommand = useCallback(() => {
    void restoreAiGuidance()
  }, [restoreAiGuidance])
  const moveDocumentToFolderCommand = useMemo(
    () => documentRetargetingUi.canMoveActiveDocumentToFolder ? documentRetargetingUi.openMoveDocumentToFolderDialog : undefined,
    [documentRetargetingUi.canMoveActiveDocumentToFolder, documentRetargetingUi.openMoveDocumentToFolderDialog],
  )
  const restoreDeletedDocumentCommand = useMemo(
    () => activeDeletedFile ? () => { void handleDiscardFile(activeDeletedFile.relativePath) } : undefined,
    [activeDeletedFile, handleDiscardFile],
  )
  const reloadFolderForCommand = fileIndex.reloadDocumentRoot
  const handleManualFolderReload = useCallback(async () => {
    const entries = await reloadFolderForCommand()
    setToastMessage(translate(
      appLocale,
      entries.length === 1 ? 'folder.toast.reloadedSingle' : 'folder.toast.reloadedMultiple',
      { count: entries.length },
    ))
    return entries
  }, [appLocale, reloadFolderForCommand, setToastMessage])

  const {
    activeTab,
    defaultDocumentWidth,
    documentWidth: activeDocumentWidth,
    setDefaultDocumentWidth: handleSetDefaultDocumentWidth,
    setDocumentWidth: handleSetActiveDocumentWidth,
    toggleDocumentWidth: handleToggleDocumentWidth,
  } = useDocumentWidthMode({
    tabs: documentActions.tabs,
    activeTabPath: documentActions.activeTabPath,
    settings,
    saveSettings,

  })
  const activeTabEntry = activeTab?.entry ?? null
  const activeTabPath = activeTabEntry?.path
  const handleSelectDocumentForPdfExport = documentActions.handleSelectDocument
  const handleExportDocumentPdfFromList = useCallback((entry: FileEntry) => {
    if (!isMarkdownEntry(entry)) return

    if (activeTabPath === entry.path) {
      pdfExportRef.current?.('note_list_context_menu')
      return
    }

    setPendingDocumentListPdfExportPath(entry.path)
    handleSelectDocumentForPdfExport(entry)
  }, [activeTabPath, handleSelectDocumentForPdfExport, pdfExportRef, setPendingDocumentListPdfExportPath])
  useEffect(() => {
    if (!pendingDocumentListPdfExportPath) return
    if (!activeTabEntry || activeTabPath !== pendingDocumentListPdfExportPath) return

    const frameId = requestAnimationFrame(() => {
      if (isMarkdownEntry(activeTabEntry)) pdfExportRef.current?.('note_list_context_menu')
      setPendingDocumentListPdfExportPath(null)
    })

    return () => cancelAnimationFrame(frameId)
  }, [activeTabEntry, activeTabPath, pendingDocumentListPdfExportPath, pdfExportRef, setPendingDocumentListPdfExportPath])

  const {
    isStartupLoading,
    isDocumentContentLoading,
    shouldShowStartupScreen,
  } = useStartupScreenState({
    aiAgentsPromptVisible: aiAgentsOnboarding.showPrompt,
    isDocumentWindow: Boolean(documentWindowParams),
    onboardingState: onboarding.state,
    runtimeMissingDocumentRootPath,
    settingsLoaded,
    showMcpSetupDialog: mcpSetupDialog.open,
    telemetryConsent: settings.telemetry_consent,
    isDocumentIndexLoading: fileIndex.isLoading,
  })
  useStartupStateMilestones({
    isDocumentContentLoading: isDocumentContentLoading && !activeTab,
    onboardingStatus: onboarding.state.status,
    settingsLoaded,
    documentRootListLoaded: folderNavigation.loaded,
  })
  const deepLinks = useDeepLinks({
    activeEntry: activeTab?.entry ?? null,
    currentDocumentRootPath: resolvedPath,
    enabled: !documentWindowParams,
    entries: visibleEntries,
    isDocumentContentLoading,
    locale: appLocale,
    onSelectDocument: documentActions.handleSelectDocument,
    onSwitchDocumentRoot: folderNavigation.selectFolder,
    reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    setToastMessage,
    documentRootListLoaded: folderNavigation.loaded,
    documentRoots: folderNavigation.recentFolders,
  })
  const { setChangesRepositoryPath, setCommitRepositoryPath, setHistoryRepositoryPath, setSyncRepositoryPath } = gitSurfaces
  useEffect(() => {
    setChangesRepositoryPath(activeEditorDocumentRootPath)
    setCommitRepositoryPath(activeEditorDocumentRootPath)
    setHistoryRepositoryPath(activeEditorDocumentRootPath)
    setSyncRepositoryPath(activeEditorDocumentRootPath)
  }, [activeEditorDocumentRootPath, setChangesRepositoryPath, setCommitRepositoryPath, setHistoryRepositoryPath, setSyncRepositoryPath])
  const documentGitUrls = useDocumentGitUrls({
    documentRootPath: resolvedPath,
    locale: appLocale,
    remoteStatusForRepository: gitSurfaces.remoteStatusForRepository,
    setToastMessage,
  })
  const commandPathRef = useRef<string | null>(null)
  useLayoutEffect(() => { commandPathRef.current = activeCommandEntry?.path ?? null }, [activeCommandEntry])
  const runFile = useManagedFileCommands({ drafts: options.draftWorkspace, open: options.openSavedDocument, activePath: documentActiveTabPathRef })
  const fileCommandActions = useRef({ saveAs: documentFiles.saveAs, newWindow: handleOpenInNewWindow, inspector: handleToggleInspector, move: moveDocumentToFolderCommand })
  useLayoutEffect(() => { fileCommandActions.current = { saveAs: documentFiles.saveAs, newWindow: handleOpenInNewWindow, inspector: handleToggleInspector, move: moveDocumentToFolderCommand } }, [documentFiles.saveAs, handleOpenInNewWindow, handleToggleInspector, moveDocumentToFolderCommand])
  const commandAiActions = useAppCommandAiActions(aiFeaturesEnabled, dialogs, aiAgentsStatus, aiGuidanceStatus, restoreAiGuidanceCommand, aiAgentPreferences)
  const undoCommand = useCallback(() => {
    if (runNativeTextHistoryCommand('undo') || managed) return
    void documentActions.handleUndo()
  }, [documentActions, managed])
  const redoCommand = useCallback(() => {
    if (runNativeTextHistoryCommand('redo') || managed) return
    void documentActions.handleRedo()
  }, [documentActions, managed])

  const commands = useAppCommands({
    onOpenFile: documentFiles.openFile,
    onSaveAs: () => { if (options.draftWorkspace?.active?.kind === 'draft') void options.draftWorkspace.saveActive().catch(options.draftWorkspace.report); else void runFile('save_as', () => fileCommandActions.current.saveAs()) },
    onCloseTab: () => {
      if (options.draftWorkspace?.activeId) void options.draftWorkspace.close(options.draftWorkspace.activeId).catch(options.draftWorkspace.report)
      else if (documentActions.activeTabPath) void documentActions.handleCloseTab(documentActions.activeTabPath)
    },
    onEditorMenuCommand: command => {
      if (command === 'rename') { if (activeCommandEntry && isMarkdownEntry(activeCommandEntry)) void runFile('rename', () => setMenuRenameEntry(activeCommandEntry)); return }
      editorMenuCommandRef.current?.(command)
    },
    onToggleSidebar: () => handleSetViewMode(sidebarVisible ? 'editor-only' : 'all'),
    menuContext: { hasBuffer: Boolean(managed), editor: editorMenuState, sidebar: sidebarVisible, history: !layout.inspectorCollapsed,
      ai: effectiveShowAIChat, aiEnabled: aiFeaturesEnabled, gitEnabled: gitFeaturesEnabled, isGit: hasGitRepository,
      canGoBack, canGoForward },
    hasActiveBuffer: Boolean(managed), activeTabPath: activeCommandEntry?.path ?? null, activeTabPathRef: commandPathRef,
    entries: visibleEntries,
    visibleDocumentsRef,
    multiSelectionCommandRef,
    modifiedCount: gitModifiedCount,
    activeDocumentModified,
    selection: effectiveSelection,
    onQuickOpen: dialogs.openQuickOpen, onCommandPalette: dialogs.openCommandPalette,
    onSearch: dialogs.openSearch,
    onFindInDocument: managed ? undefined : findInDocumentCommand,
    onReplaceInDocument: managed || activeDeletedFile ? undefined : replaceInDocumentCommand,
    onTurnCurrentBlockInto: managed || activeDeletedFile ? undefined : turnCurrentBlockIntoCommand,
    onPastePlainText: pastePlainTextCommand,
    onCreateDocument: documentActions.handleCreateDocumentImmediate,
    onSave: () => { if (options.draftWorkspace?.active) void options.draftWorkspace.saveActive().catch(options.draftWorkspace.report); else appSave.handleSave() },
    onUndo: undoCommand,
    onRedo: redoCommand,
    canUndo: documentActions.canUndo,
    canRedo: documentActions.canRedo,
    undoLabel: documentActions.undoLabel,
    redoLabel: documentActions.redoLabel,
    onOpenSettings: handleOpenSettings,
    onOpenFeedback: openFeedback,
    onDeleteDocument: path => { void runFile('delete', () => deleteActions.handleDeleteDocument(path)) },
    onCommitPush: handleCommitPush,
    onGenerateCommitMessage: commitFlow.openCommitDialogWithGeneratedMessage,
    gitRepositories,
    gitFeaturesEnabled,
    hasGitRepository,
    onInitializeGit: openGitSetupDialog,
    onPull: handlePullSelectedRepository,
    onPullRepository: handlePullRepository,
    onResolveConflicts: conflictFlow.handleOpenConflictResolver,
    onSetViewMode: handleSetViewMode,
    onToggleInspector: () => { void runFile('history', () => fileCommandActions.current.inspector()) },
    onToggleDiff: managed ? undefined : toggleDiffCommand,
    onToggleRawEditor: toggleRawEditorCommand,
    onToggleTableOfContents: managed ? undefined : toggleTableOfContentsCommand,
    onExportDocumentAsPdf: managed || activeDeletedFile ? undefined : exportDocumentPdfCommand,
    documentWidth: activeDocumentWidth,
    defaultDocumentWidth,
    onSetDocumentWidth: managed ? undefined : handleSetActiveDocumentWidth,
    onSetDefaultDocumentWidth: handleSetDefaultDocumentWidth,
    onZoomIn: zoom.zoomIn, onZoomOut: zoom.zoomOut, onZoomReset: zoom.zoomReset,
    zoomLevel: zoom.zoomLevel,
    onSelect: handleSetSelection,
    onRenameFolder: folderActions.renameSelectedFolder,
    onDeleteFolder: folderActions.deleteSelectedFolder,
    onRevealSelectedFolder: fileActions.revealSelectedFolder,
    onCopySelectedFolderPath: fileActions.copySelectedFolderPath,
    onReplaceActiveTab: documentActions.handleReplaceActiveTab,
    onSelectDocument: documentActions.handleSelectDocument,
    onGoBack: handleGoBack, onGoForward: handleGoForward,
    canGoBack: canGoBack, canGoForward: canGoForward,
    onOpenFolder: folderNavigation.openFolder,
    onCreateFolder: folderNavigation.createFolder,
    ...commandAiActions,
    onCheckForUpdates: handleCheckForUpdates,
    onRemoveActiveFolder: folderNavigation.selectedRoot ? removeActiveFolderCommand : undefined,
    recentFolderCount: folderNavigation.recentFolders.length,
    locale: appLocale,
    systemLocale,
    selectedUiLanguage,
    onSetUiLanguage: handleSetUiLanguage,
    onSetThemeMode: handleSetThemeMode,
    mcpStatus: mcpSetupDialog.status,
    onInstallMcp: mcpSetupDialog.openDialog,
    onReloadFolder: handleManualFolderReload,
    onMoveDocumentToFolder: moveDocumentToFolderCommand ? () => { void runFile('move', () => fileCommandActions.current.move?.()) } : undefined,
    canMoveDocumentToFolder: documentRetargetingUi.canMoveActiveDocumentToFolder,
    onOpenInNewWindow: () => { void runFile('new_window', () => fileCommandActions.current.newWindow()) },
    onRevealActiveFile: fileActions.revealFile,
    onCopyActiveFilePath: fileActions.copyFilePath,
    onOpenActiveFileExternal: path => { void runFile('new_window', () => fileActions.openExternalFile(path)) },
    onRestoreDeletedDocument: restoreDeletedDocumentCommand,
    canRestoreDeletedDocument: !!activeDeletedFile,
  })


  return { activeTab, restoreAiGuidance, isStartupLoading, shouldShowStartupScreen, menuRenameEntry, setMenuRenameEntry, sidebarVisible, documentRetargetingUi, handleCollapseSidebar, isDocumentContentLoading, documentListVisible, handleSetViewMode, handleExportDocumentPdfFromList, documentGitUrls, handleToggleInspector, deepLinks, activeTabEntry, activeDocumentWidth, handleToggleDocumentWidth, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, editorMenuCommandRef, setEditorMenuState, turnCurrentBlockIntoRef, findInDocumentRef, diffToggleRef, updateStatus, updateActions, zoom, buildNumber, handleCheckForUpdates, commands }
}

function useDocumentMenuState(options: Pick<Options, 'layout' | 'documentWindowParams'>) {
  const { layout, documentWindowParams } = options
  const {
    buildNumber,
    diffToggleRef,
    findInDocumentRef,
    handleCollapseSidebar,
    handleSetViewMode,
    handleToggleInspector,
    documentListVisible,
    pdfExportRef,
    rawToggleRef,
    sidebarVisible,
    tableOfContentsToggleRef,
    zoom,
  } = useAppWindowControls({
    layout,
    windowMode: Boolean(documentWindowParams),
  })
  const [menuRenameEntry, setMenuRenameEntry] = useState<FileEntry | null>(null)
  const editorMenuCommandRef = useRef<((command: string) => void) | null>(null)
  const [editorMenuState, setEditorMenuState] = useState<EditorMenuState>()
  const turnCurrentBlockIntoRef = useRef<((target: RichEditorBlockTypeDefinition) => void) | null>(null)


  return { diffToggleRef, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, findInDocumentRef, turnCurrentBlockIntoRef, setMenuRenameEntry, editorMenuCommandRef, handleSetViewMode, sidebarVisible, editorMenuState, handleToggleInspector, zoom, menuRenameEntry, handleCollapseSidebar, documentListVisible, setEditorMenuState, buildNumber }
}
import type { DraftWorkspace } from '../hooks/useDraftWorkspace'
