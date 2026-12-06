import type { DocumentMenuContext } from './documentMenuState'
import type { AiAgentId, AiAgentsStatus } from '../lib/aiAgents'
import type { AppLocale, UiLanguagePreference } from '../lib/i18n'
import type { ThemeMode } from '../lib/themeMode'
import type { AiGuidanceStatus } from '../lib/aiGuidance'
import type { DocumentWidthMode, DocumentNavigationSelection, FileEntry } from '../types'
import type { ViewMode } from './useViewMode'
import type { ImmediateCreateOptions } from './useDocumentCreation'
import type { DocumentListMultiSelectionCommands } from '../components/document-list/multiSelectionCommands'
import type { GitRepositoryOption } from '../utils/gitRepositories'
import type { RichEditorBlockTypeDefinition } from '../utils/richEditorBlockTypes'
import type { useCommandRegistry } from './useCommandRegistry'

export interface AppCommandsConfig {
  hasActiveBuffer?: boolean
  onEditorMenuCommand?: (command: string) => void
  onToggleSidebar?: () => void
  menuContext?: DocumentMenuContext
  onOpenFile?: () => void
  onSaveAs?: () => void
  onCloseTab?: () => void
  activeTabPath: string | null
  activeTabPathRef: React.MutableRefObject<string | null>
  entries: FileEntry[]
  visibleDocumentsRef: React.RefObject<FileEntry[]>
  multiSelectionCommandRef: React.MutableRefObject<DocumentListMultiSelectionCommands | null>
  modifiedCount: number
  selection: DocumentNavigationSelection
  onQuickOpen: () => void
  onCommandPalette: () => void
  onSearch: () => void
  onFindInDocument?: () => void
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  undoLabel?: string | null
  redoLabel?: string | null
  onReplaceInDocument?: () => void
  onPastePlainText: () => void
  onCreateDocument: (options?: ImmediateCreateOptions) => void
  onSave: () => void
  onOpenSettings: () => void
  onOpenFeedback?: () => void
  onDeleteDocument: (path: string) => void
  onCommitPush: () => void
  onGenerateCommitMessage?: () => void
  onPull?: () => void
  onPullRepository?: (path: string) => void
  onResolveConflicts?: () => void
  onSetViewMode: (mode: ViewMode) => void
  onToggleInspector: () => void
  onToggleDiff?: () => void
  onToggleRawEditor?: () => void
  documentWidth?: DocumentWidthMode
  defaultDocumentWidth?: DocumentWidthMode
  onSetDocumentWidth?: (mode: DocumentWidthMode) => void
  onSetDefaultDocumentWidth?: (mode: DocumentWidthMode) => void
  activeDocumentModified: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  zoomLevel: number
  onSelect: (sel: DocumentNavigationSelection) => void
  onRenameFolder?: () => void
  onDeleteFolder?: () => void
  onReplaceActiveTab: (entry: FileEntry) => void
  onSelectDocument: (entry: FileEntry) => void
  onGoBack?: () => void
  onGoForward?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
  onOpenFolder?: () => void
  onCreateFolder?: () => void
  onAddRemote?: () => void
  canAddRemote?: boolean
  gitFeaturesEnabled?: boolean
  hasGitRepository?: boolean
  gitRepositories?: GitRepositoryOption[]
  onInitializeGit?: () => void
  aiFeaturesEnabled?: boolean
  onToggleAIChat?: () => void
  onToggleTableOfContents?: () => void
  onCheckForUpdates?: () => void
  onRemoveActiveFolder?: () => void
  recentFolderCount?: number
  locale?: AppLocale
  systemLocale?: AppLocale
  selectedUiLanguage?: UiLanguagePreference
  onSetUiLanguage?: (language: UiLanguagePreference) => void
  onSetThemeMode?: (mode: ThemeMode) => void
  mcpStatus?: string
  onInstallMcp?: () => void
  aiAgentsStatus?: AiAgentsStatus
  aiGuidanceStatus?: AiGuidanceStatus
  onOpenAiAgents?: () => void
  onRestoreAiGuidance?: () => void
  onSetDefaultAiAgent?: (agent: AiAgentId) => void
  selectedAiAgent?: AiAgentId
  onCycleDefaultAiAgent?: () => void
  selectedAiAgentLabel?: string
  claudeCodeStatus?: string
  claudeCodeVersion?: string
  onReloadFolder?: () => void
  onMoveDocumentToFolder?: () => void
  canMoveDocumentToFolder?: boolean
  onTurnCurrentBlockInto?: (target: RichEditorBlockTypeDefinition) => void
  onOpenInNewWindow?: () => void
  onRevealActiveFile?: (path: string) => void
  onCopyActiveFilePath?: (path: string) => void
  onOpenActiveFileExternal?: (path: string) => void
  onExportDocumentAsPdf?: () => void
  onRevealSelectedFolder?: () => void
  onCopySelectedFolderPath?: () => void
  onRestoreDeletedDocument?: () => void
  canRestoreDeletedDocument?: boolean
}

export type CommandRegistryConfig = Parameters<typeof useCommandRegistry>[0]
export type CommandRegistrySelectionState = Pick<
  CommandRegistryConfig,
  | 'activeDocumentModified'
  | 'onZoomIn'
  | 'onZoomOut'
  | 'onZoomReset'
  | 'zoomLevel'
  | 'onSelect'
  | 'onRenameFolder'
  | 'onDeleteFolder'
  | 'onRevealSelectedFolder'
  | 'onCopySelectedFolderPath'
  | 'onGoBack'
  | 'onGoForward'
  | 'canGoBack'
  | 'canGoForward'
  | 'selection'
>
export type CommandRegistryCoreActions = Pick<
  CommandRegistryConfig,
  | 'activeTabPath'
  | 'hasActiveBuffer'
  | 'entries'
  | 'modifiedCount'
  | 'onQuickOpen'
  | 'onCreateDocument'
  | 'onSave'
  | 'onUndo'
  | 'onRedo'
  | 'canUndo'
  | 'canRedo'
  | 'undoLabel'
  | 'redoLabel'
  | 'onFindInDocument'
  | 'onReplaceInDocument'
  | 'onPastePlainText'
  | 'onTurnCurrentBlockInto'
  | 'onOpenSettings'
  | 'onOpenFeedback'
  | 'onDeleteDocument'
  | 'onCommitPush'
  | 'onGenerateCommitMessage'
  | 'onPull'
  | 'onPullRepository'
  | 'onResolveConflicts'
  | 'onSetViewMode'
  | 'onToggleInspector'
  | 'onToggleDiff'
  | 'onToggleRawEditor'
  | 'documentWidth'
  | 'defaultDocumentWidth'
  | 'onSetDocumentWidth'
  | 'onSetDefaultDocumentWidth'
  | 'onToggleAIChat'
  | 'onToggleTableOfContents'
>
export type CommandRegistryFolderActions = Pick<
  CommandRegistryConfig,
  | 'onOpenFolder'
  | 'onCreateFolder'
  | 'onAddRemote'
  | 'canAddRemote'
  | 'gitFeaturesEnabled'
  | 'hasGitRepository'
  | 'gitRepositories'
  | 'onInitializeGit'
  | 'onCheckForUpdates'
  | 'locale'
  | 'systemLocale'
  | 'selectedUiLanguage'
  | 'onSetUiLanguage'
  | 'onSetThemeMode'
  | 'onRemoveActiveFolder'
  | 'recentFolderCount'
  | 'onReloadFolder'
  | 'onOpenInNewWindow'
  | 'onRevealActiveFile'
  | 'onCopyActiveFilePath'
  | 'onOpenActiveFileExternal'
  | 'onRestoreDeletedDocument'
  | 'canRestoreDeletedDocument'
>
export type CommandRegistryAiActions = Pick<
  CommandRegistryConfig,
  | 'aiFeaturesEnabled'
  | 'mcpStatus'
  | 'onInstallMcp'
  | 'aiAgentsStatus'
  | 'aiGuidanceStatus'
  | 'onOpenAiAgents'
  | 'onRestoreAiGuidance'
  | 'onSetDefaultAiAgent'
  | 'selectedAiAgent'
  | 'onCycleDefaultAiAgent'
  | 'selectedAiAgentLabel'
>
export type CommandRegistryDocumentActions = Pick<
  CommandRegistryConfig,
  | 'onMoveDocumentToFolder'
  | 'canMoveDocumentToFolder'
  | 'onTurnCurrentBlockInto'
  | 'onExportDocumentAsPdf'
>

