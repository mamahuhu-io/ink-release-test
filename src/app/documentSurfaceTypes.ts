import type { useDocumentFileAccess } from '../hooks/useDocumentFileAccess'
import type { DetectedRename } from '../components/RenameDetectedBanner'
import type { ReactNode, RefObject } from 'react'
import type { useAiWorkspacePublishedContext } from '../hooks/useAiWorkspacePublishedContext'
import type { useConflictResolver } from '../hooks/useConflictResolver'
import type { useDocumentFiles } from '../hooks/useDocumentFiles'
import type { useMcpSetupDialogController } from '../hooks/useMcpSetupDialogController'
import type { useDocumentActions } from '../hooks/useDocumentActions'
import type { AiTarget } from '../lib/aiTargets'
import type { FileEntry } from '../types'
import type { DocumentWindowParams } from '../utils/windowMode'
import type { useDocumentCommands } from './useDocumentCommands'
import type { useDocumentExternalChanges } from './useDocumentExternalChanges'
import type { useDocumentFileOperations } from './useDocumentFileOperations'
import type { useDocumentGitWorkflows } from './useDocumentGitWorkflows'
import type { useDocumentNavigationContext } from './useDocumentNavigation'

export type DocumentApplicationOptions = Pick<ReturnType<typeof useDocumentNavigationContext>, 'settingsLoaded' | 'aiFeaturesEnabled' | 'allDocumentsFileVisibility' | 'aiWorkspaceWindowContext' | 'effectiveSelection' | 'visibleEntries' | 'fileIndex' | 'saveSettings' | 'settings' | 'lastAiWorkspaceConversationId' | 'effectiveShowAIChat' | 'aiAgentsStatus' | 'aiAgentPreferences' | 'handleActiveAiWorkspaceConversationChange' | 'handleActiveAiWorkspaceTargetChange' | 'closeAIChat' | 'handleOpenAiSettings' | 'setToastMessage' | 'aiGuidanceStatus' | 'appLocale' | 'aiAgentsOnboarding' | 'networkStatus' | 'onboarding' | 'runtimeMissingDocumentRootPath' | 'toastMessage' | 'folderNavigation' | 'isChangesSelection' | 'gitSurfaces' | 'dateDisplayFormat' | 'layout' | 'fileActions' | 'handleSetSelection' | 'resolvedPath' | 'documentRootOrder' | 'gitHistoryRefreshKey' | 'gitRepositories' | 'documentRootPreferences' | 'visibleDocumentsRef' | 'multiSelectionCommandRef' | 'handleToggleAiWorkspace' | 'writableDocumentRootPaths' | 'inspectorDocumentRoots' | 'multipleDocumentRootsEnabled' | 'openFeedback' | 'openDocs' | 'dialogs' | 'gitFeaturesEnabled' | 'openGitSetupDialog' | 'documentThemeMode' | 'handleToggleThemeMode' | 'shouldShowGitSetupDialog' | 'handleInitGitRepo' | 'dismissGitSetupDialog' | 'neverForDocumentRootGitSetupDialog' | 'documentRoots' | 'settingsInitialSectionId' | 'systemLocale' | 'gitRepoState' | 'showFeedback' | 'closeFeedback'> &
Pick<ReturnType<typeof useDocumentCommands>, 'activeTab' | 'restoreAiGuidance' | 'isStartupLoading' | 'shouldShowStartupScreen' | 'menuRenameEntry' | 'setMenuRenameEntry' | 'sidebarVisible' | 'documentRetargetingUi' | 'handleCollapseSidebar' | 'isDocumentContentLoading' | 'documentListVisible' | 'handleSetViewMode' | 'handleExportDocumentPdfFromList' | 'documentGitUrls' | 'handleToggleInspector' | 'deepLinks' | 'activeTabEntry' | 'activeDocumentWidth' | 'handleToggleDocumentWidth' | 'rawToggleRef' | 'tableOfContentsToggleRef' | 'pdfExportRef' | 'editorMenuCommandRef' | 'setEditorMenuState' | 'turnCurrentBlockIntoRef' | 'findInDocumentRef' | 'diffToggleRef' | 'updateStatus' | 'updateActions' | 'zoom' | 'buildNumber' | 'handleCheckForUpdates' | 'commands'> &
Pick<ReturnType<typeof useDocumentExternalChanges>, 'documentChangeBridge' | 'handleGoBack' | 'handleGoForward' | 'canGoBack' | 'canGoForward' | 'conflictFlow' | 'autoSync'> &
Pick<ReturnType<typeof useDocumentGitWorkflows>, 'selectedChangesModifiedFiles' | 'deleteActions' | 'handlePulseOpenDocument' | 'handleReplaceActiveTabWithQueuedDiff' | 'handleDiscardFile' | 'handleOpenDeletedDocument' | 'loadDiffForPath' | 'loadDiffAtCommitForPath' | 'pendingDiffRequest' | 'handlePendingDiffHandled' | 'gitHistory' | 'activeDeletedFile' | 'handleTrackedContentChange' | 'handleTrackedSave' | 'gitModifiedCount' | 'handleCommitPush' | 'commitFlow' | 'hasGitRepository' | 'handlePullSelectedRepository' | 'handlePullAndPushSelectedRepository' | 'commitModifiedFiles' | 'suggestedCommitMessage'> &
Pick<ReturnType<typeof useDocumentFileOperations>, 'handleDocumentFilenameRename' | 'handleCreateFolder' | 'folderActions' | 'aiActivity' | 'handleOpenEntryInNewWindow' | 'handleUpdateAllDocumentsDocumentListProperties'> &
{
  completeDraftRecovery: ReturnType<typeof useDocumentFileOperations>['appSave']['completeDraftRecovery']
  draftWorkspace?: DraftWorkspace
  documentActions: Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  activeEditorDocumentRootPath: string
  documentAccess: ReturnType<typeof useDocumentFileAccess>
  documentFiles: ReturnType<typeof useDocumentFiles>
  documentWindowParams: DocumentWindowParams | null
  mcpSetupDialog: ReturnType<typeof useMcpSetupDialogController>
  flushPendingEditorContentRef: RefObject<((path: string) => void) | null>
  flushPendingRawContentRef: RefObject<((path: string) => void) | null>
  detectedRenames: DetectedRename[]
  handleUpdateWikilinks: () => Promise<void>
  handleDismissRenames: () => void
  handleOpenSettings: () => void
  handleOpenDocumentRootSettings: () => void
  quickPromptTargetReady: boolean
  quickPromptTarget: AiTarget
  loadDocumentEntry: (path: string) => Promise<FileEntry | null>
  conflictResolver: ReturnType<typeof useConflictResolver>
}

export type DocumentSurfaceContext = DocumentApplicationOptions & {
 aiDocumentList: ReturnType<typeof useAiWorkspacePublishedContext>['documentList']
 aiDocumentListFilter: ReturnType<typeof useAiWorkspacePublishedContext>['documentListFilter']
 aiWorkspaceSurface: ReactNode
 documentListModifiedFiles: DocumentApplicationOptions['selectedChangesModifiedFiles'] | undefined
 documentListModifiedFilesError: DocumentApplicationOptions['gitSurfaces']['changesModifiedFilesError'] | null
}
import type { DraftWorkspace } from '../hooks/useDraftWorkspace'
