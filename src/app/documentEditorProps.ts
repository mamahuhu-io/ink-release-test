import { documentEditorEntries } from '../utils/documentEditorEntries'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function documentContentProps(options: DocumentSurfaceContext) {
  const { documentActions, fileIndex, documentAccess, documentRoots, isDocumentContentLoading, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled } = options
  return {
    tabs: documentActions.tabs,
    activeTabPath: documentActions.activeTabPath,
    isDocumentContentLoading: isDocumentContentLoading,
    entries: documentEditorEntries(fileIndex.entries, documentActions.tabs, documentAccess.files, documentRoots.paths),
    onNavigateWikilink: documentActions.handleNavigateWikilink,
    onLoadDiff: loadDiffForPath,
    onLoadDiffAtCommit: loadDiffAtCommitForPath,
    pendingCommitDiffRequest: pendingDiffRequest,
    onPendingCommitDiffHandled: handlePendingDiffHandled,
    getDocumentStatus: fileIndex.getDocumentStatus,
    onCreateDocument: documentActions.handleCreateDocumentImmediate,
  }
}

export function documentInspectorProps(options: DocumentSurfaceContext) {
  const { activeTab, aiAgentPreferences, setToastMessage, layout, handleToggleInspector, gitHistory } = options
  return {
    inspectorCollapsed: layout.inspectorCollapsed,
    onToggleInspector: handleToggleInspector,
    inspectorWidth: layout.inspectorWidth,
    defaultAiAgent: aiAgentPreferences.defaultAiAgent,
    defaultAiTarget: aiAgentPreferences.defaultAiTarget,
    defaultAiAgentReadiness: aiAgentPreferences.defaultAiAgentReadiness,
    defaultAiAgentReady: aiAgentPreferences.defaultAiAgentReady,
    onUnsupportedAiPaste: setToastMessage,
    onInspectorResize: layout.handleInspectorResize,
    inspectorEntry: activeTab?.entry ?? null,
    inspectorContent: activeTab?.content ?? null,
    gitHistory: gitHistory,
  }
}

export function documentAiProps(options: DocumentSurfaceContext) {
  const { aiFeaturesEnabled, effectiveShowAIChat, activeEditorDocumentRootPath, handleToggleAiWorkspace, writableDocumentRootPaths, aiDocumentList, aiDocumentListFilter, aiWorkspaceSurface } = options
  return {
    showAIChat: effectiveShowAIChat,
    onToggleAIChat: aiFeaturesEnabled ? handleToggleAiWorkspace : undefined,
    aiWorkspaceSurface: aiWorkspaceSurface,
    documentRootPath: activeEditorDocumentRootPath,
    documentRootPaths: writableDocumentRootPaths,
    documentList: aiDocumentList,
    documentListFilter: aiDocumentListFilter,
  }
}

export function documentEditableActions(options: DocumentSurfaceContext) {
  const { handleDocumentFilenameRename, deleteActions, documentGitUrls, activeDeletedFile, deepLinks, activeTabEntry } = options
  if (activeDeletedFile) return {}
  return {
    onCopyDeepLink: deepLinks.copyEntryDeepLink,
    onCopyGitUrl: !activeTabEntry || !documentGitUrls.canCopyEntryGitUrl(activeTabEntry) ? undefined : documentGitUrls.copyEntryGitUrl,
    onDeleteDocument: deleteActions.handleDeleteDocument,
    onRenameFilename: handleDocumentFilenameRename,
  }
}

export function documentFileProps(options: DocumentSurfaceContext) {
  const { fileActions, handleTrackedContentChange, handleTrackedSave } = options
  return {
    onRevealFile: fileActions.revealFile,
    onCopyFilePath: fileActions.copyFilePath,
    onOpenExternalFile: fileActions.openExternalFile,
    onContentChange: handleTrackedContentChange,
    onSave: handleTrackedSave,
  }
}

export function documentControlProps(options: DocumentSurfaceContext) {
  const { activeDocumentWidth, handleToggleDocumentWidth, rawToggleRef, tableOfContentsToggleRef, pdfExportRef, editorMenuCommandRef, setEditorMenuState, turnCurrentBlockIntoRef, findInDocumentRef, diffToggleRef } = options
  return {
    documentWidth: activeDocumentWidth,
    onToggleDocumentWidth: handleToggleDocumentWidth,
    rawToggleRef: rawToggleRef,
    tableOfContentsToggleRef: tableOfContentsToggleRef,
    pdfExportRef: pdfExportRef,
    editorMenuCommandRef: editorMenuCommandRef,
    onEditorMenuStateChange: setEditorMenuState,
    turnCurrentBlockIntoRef: turnCurrentBlockIntoRef,
    findInDocumentRef: findInDocumentRef,
    diffToggleRef: diffToggleRef,
  }
}

export function documentNavigationProps(options: DocumentSurfaceContext) {
  const { sidebarVisible, handleGoBack, handleGoForward, canGoBack, canGoForward, documentListVisible } = options
  return {
    canGoBack: canGoBack,
    canGoForward: canGoForward,
    onGoBack: handleGoBack,
    onGoForward: handleGoForward,
    leftPanelsCollapsed: !sidebarVisible && !documentListVisible,
  }
}

export function documentChangeProps(options: DocumentSurfaceContext) {
  const { setToastMessage, documentChangeBridge, appLocale, conflictFlow, flushPendingEditorContentRef, flushPendingRawContentRef } = options
  return {
    onFileCreated: documentChangeBridge.handleAgentFileCreated,
    onFileModified: documentChangeBridge.handleAgentFileModified,
    onDocumentFilesChanged: documentChangeBridge.handleAgentFilesChanged,
    isConflicted: conflictFlow.isConflicted,
    onKeepMine: conflictFlow.handleKeepMine,
    onKeepTheirs: conflictFlow.handleKeepTheirs,
    flushPendingEditorContentRef: flushPendingEditorContentRef,
    flushPendingRawContentRef: flushPendingRawContentRef,
    onToast: setToastMessage,
    locale: appLocale,
  }
}

