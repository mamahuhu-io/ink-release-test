import { isDocumentCommand } from './documentCommandPolicy'
import { useMemo } from 'react'
import type { CommandAction } from './commands/types'
import type { AiAgentId, AiAgentsStatus } from '../lib/aiAgents'
import type { AppLocale, UiLanguagePreference } from '../lib/i18n'
import type { ThemeMode } from '../lib/themeMode'
import type { AiGuidanceStatus } from '../lib/aiGuidance'
import type { DocumentWidthMode, DocumentNavigationSelection, FileEntry } from '../types'
import type { ViewMode } from './useViewMode'
import { buildNavigationCommands } from './commands/navigationCommands'
import { buildDocumentCommands } from './commands/documentCommands'
import { buildGitCommands } from './commands/gitCommands'
import { buildViewCommands } from './commands/viewCommands'
import { buildSettingsCommands } from './commands/settingsCommands'
import { buildAiAgentCommands } from './commands/aiAgentCommands'
import { localizeCommandActions } from './commands/localizeCommands'
import type { GitRepositoryOption } from '../utils/gitRepositories'
import type { ImmediateCreateOptions } from './useDocumentCreation'
import type { RichEditorBlockTypeDefinition } from '../utils/richEditorBlockTypes'

// Shared command types and helpers
export type { CommandAction, CommandGroup } from './commands/types'
export { groupSortKey } from './commands/types'
export { buildViewCommands } from './commands/viewCommands'

interface CommandRegistryConfig {
  hasActiveBuffer?: boolean
  activeTabPath: string | null
  entries: FileEntry[]
  modifiedCount: number
  mcpStatus?: string
  onInstallMcp?: () => void
  aiFeaturesEnabled?: boolean
  aiAgentsStatus?: AiAgentsStatus
  aiGuidanceStatus?: AiGuidanceStatus
  onOpenAiAgents?: () => void
  onRestoreAiGuidance?: () => void
  onSetDefaultAiAgent?: (agent: AiAgentId) => void
  selectedAiAgent?: AiAgentId
  onCycleDefaultAiAgent?: () => void
  selectedAiAgentLabel?: string
  onReloadFolder?: () => void
  locale?: AppLocale
  systemLocale?: AppLocale
  selectedUiLanguage?: UiLanguagePreference
  onSetUiLanguage?: (language: UiLanguagePreference) => void
  onSetThemeMode?: (mode: ThemeMode) => void
  onMoveDocumentToFolder?: () => void
  canMoveDocumentToFolder?: boolean
  onTurnCurrentBlockInto?: (target: RichEditorBlockTypeDefinition) => void
  onOpenInNewWindow?: () => void
  onRevealActiveFile?: (path: string) => void
  onCopyActiveFilePath?: (path: string) => void
  onOpenActiveFileExternal?: (path: string) => void
  onExportDocumentAsPdf?: () => void
  onRestoreDeletedDocument?: () => void
  canRestoreDeletedDocument?: boolean
  onQuickOpen: () => void
  onCreateDocument: (options?: ImmediateCreateOptions) => void
  onSave: () => void
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  undoLabel?: string | null
  redoLabel?: string | null
  onPastePlainText: () => void
  onOpenSettings: () => void
  onOpenFeedback?: () => void
  onOpenFolder?: () => void
  onCreateFolder?: () => void
  onAddRemote?: () => void
  canAddRemote?: boolean
  gitFeaturesEnabled?: boolean
  hasGitRepository?: boolean
  gitRepositories?: GitRepositoryOption[]
  onInitializeGit?: () => void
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
  onFindInDocument?: () => void
  onReplaceInDocument?: () => void
  documentWidth?: DocumentWidthMode
  defaultDocumentWidth?: DocumentWidthMode
  onSetDocumentWidth?: (mode: DocumentWidthMode) => void
  onSetDefaultDocumentWidth?: (mode: DocumentWidthMode) => void
  onToggleAIChat?: () => void
  onToggleTableOfContents?: () => void
  activeDocumentModified: boolean
  onCheckForUpdates?: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  zoomLevel: number
  onSelect: (sel: DocumentNavigationSelection) => void
  onRenameFolder?: () => void
  onDeleteFolder?: () => void
  onRevealSelectedFolder?: () => void
  onCopySelectedFolderPath?: () => void
  onGoBack?: () => void
  onGoForward?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
  onRemoveActiveFolder?: () => void
  recentFolderCount?: number
  selection?: DocumentNavigationSelection
}

function currentFolderCreateOptions(selection: DocumentNavigationSelection | undefined): ImmediateCreateOptions | undefined {
  if (selection?.kind !== 'folder') return undefined
  return {
    creationPath: 'folder_command_palette',
    folderPath: selection.path,
    documentRootPath: selection.rootPath,
  }
}

function useNavigationCommands(config: CommandRegistryConfig): CommandAction[] {
  const { onQuickOpen, onSelect, selection, onRenameFolder, onDeleteFolder, onRevealSelectedFolder, onCopySelectedFolderPath, onGoBack, onGoForward, canGoBack, canGoForward } = config
  return useMemo(() => buildNavigationCommands({
    onQuickOpen,
    onSelect,
    selection,
    onRenameFolder,
    onDeleteFolder,
    onRevealSelectedFolder,
    onCopySelectedFolderPath,
    onGoBack,
    onGoForward,
    canGoBack,
    canGoForward,
  }), [
    onQuickOpen, onSelect, selection, onRenameFolder, onDeleteFolder,
    onRevealSelectedFolder, onCopySelectedFolderPath, onGoBack, onGoForward, canGoBack, canGoForward,
  ])
}

function useGitCommands(config: CommandRegistryConfig): CommandAction[] {
  const { modifiedCount, gitFeaturesEnabled, hasGitRepository, gitRepositories, onCommitPush, onGenerateCommitMessage, onInitializeGit, onPull, onPullRepository, onResolveConflicts, onSelect } = config
  return useMemo(() => buildGitCommands({
    modifiedCount,
    gitFeaturesEnabled,
    hasGitRepository,
    repositories: gitRepositories,
    canAddRemote: config.canAddRemote ?? false,
    onAddRemote: config.onAddRemote,
    onCommitPush,
    onGenerateCommitMessage,
    onInitializeGit,
    onPull,
    onPullRepository,
    onResolveConflicts,
    onSelect,
  }), [
    modifiedCount, gitFeaturesEnabled, hasGitRepository, gitRepositories, config.canAddRemote, config.onAddRemote,
    onCommitPush, onGenerateCommitMessage, onInitializeGit, onPull, onPullRepository, onResolveConflicts, onSelect,
  ])
}

function useAiCommands(config: CommandRegistryConfig): CommandAction[] {
  const { aiFeaturesEnabled, aiAgentsStatus, aiGuidanceStatus, selectedAiAgent, selectedAiAgentLabel, onOpenAiAgents, onRestoreAiGuidance, onSetDefaultAiAgent, onCycleDefaultAiAgent } = config
  return useMemo(() => buildAiAgentCommands({
    aiFeaturesEnabled,
    aiAgentsStatus,
    aiGuidanceStatus,
    selectedAiAgent,
    selectedAiAgentLabel,
    onOpenAiAgents,
    onRestoreAiGuidance,
    onSetDefaultAiAgent,
    onCycleDefaultAiAgent,
  }), [
    aiFeaturesEnabled,
    aiAgentsStatus, aiGuidanceStatus, selectedAiAgent, selectedAiAgentLabel,
    onOpenAiAgents, onRestoreAiGuidance, onSetDefaultAiAgent, onCycleDefaultAiAgent,
  ])
}

function useDocumentCommands(config: CommandRegistryConfig): CommandAction[] {
  const { activeTabPath, entries, locale, onMoveDocumentToFolder, canMoveDocumentToFolder, onTurnCurrentBlockInto, onOpenInNewWindow, onRevealActiveFile, onCopyActiveFilePath, onOpenActiveFileExternal, onExportDocumentAsPdf, onRestoreDeletedDocument, canRestoreDeletedDocument, onCreateDocument, onSave, onUndo, onRedo, canUndo, canRedo, undoLabel, redoLabel, onPastePlainText, onDeleteDocument, onFindInDocument, onReplaceInDocument, selection } = config
  const hasActiveDocument = activeTabPath !== null
  const activeEntry = useMemo(
    () => (hasActiveDocument ? entries.find(e => e.path === activeTabPath) : undefined),
    [entries, activeTabPath, hasActiveDocument],
  )
  const folderCreateOptions = useMemo(() => currentFolderCreateOptions(selection), [selection])
  return useMemo(() => buildDocumentCommands({
    hasActiveDocument, hasActiveBuffer: config.hasActiveBuffer, activeTabPath, activeFileKind: activeEntry?.fileKind ?? 'markdown', locale,
    currentFolderCreateOptions: folderCreateOptions, onCreateDocument, onSave,
    onUndo, onRedo, canUndo, canRedo, undoLabel, redoLabel,
    onFindInDocument, onReplaceInDocument, onPastePlainText,
    onDeleteDocument, onMoveDocumentToFolder, canMoveDocumentToFolder,
    onTurnCurrentBlockInto,
    onOpenInNewWindow,
    onRevealActiveFile, onCopyActiveFilePath, onOpenActiveFileExternal,
    onExportDocumentAsPdf,
    onRestoreDeletedDocument, canRestoreDeletedDocument,
  }), [
    hasActiveDocument, config.hasActiveBuffer, activeTabPath, activeEntry?.fileKind, locale,
    folderCreateOptions, onCreateDocument, onSave, onUndo, onRedo, canUndo, canRedo, undoLabel, redoLabel,
    onFindInDocument, onReplaceInDocument, onPastePlainText, onDeleteDocument, onMoveDocumentToFolder, canMoveDocumentToFolder, onTurnCurrentBlockInto,
    onOpenInNewWindow,
    onRevealActiveFile, onCopyActiveFilePath, onOpenActiveFileExternal,
    onExportDocumentAsPdf,
    onRestoreDeletedDocument, canRestoreDeletedDocument,
  ])
}

export function useCommandRegistry(config: CommandRegistryConfig): CommandAction[] {
  const {
    activeTabPath,
    onOpenSettings, onOpenFeedback,
    onSetViewMode, onToggleInspector, onToggleDiff, onToggleRawEditor, documentWidth, defaultDocumentWidth, onSetDocumentWidth, onSetDefaultDocumentWidth, onToggleAIChat, onToggleTableOfContents, onOpenFolder, onCreateFolder,
    activeDocumentModified,
    onZoomIn, onZoomOut, onZoomReset, zoomLevel,
    onCheckForUpdates, onRemoveActiveFolder, recentFolderCount,
    mcpStatus, onInstallMcp, aiFeaturesEnabled,
    onReloadFolder,
    locale, systemLocale, selectedUiLanguage, onSetUiLanguage, onSetThemeMode,
    } = config

  const hasActiveDocument = activeTabPath !== null || Boolean(config.hasActiveBuffer)

  const navigationCommands = useNavigationCommands(config)

  const documentCommands = useDocumentCommands(config)

  const gitCommands = useGitCommands(config)

  const viewCommands = useMemo(() => buildViewCommands({
    aiFeaturesEnabled,
    hasActiveDocument, activeDocumentModified, onSetViewMode, onToggleInspector,
    onToggleDiff, onToggleRawEditor, documentWidth, defaultDocumentWidth, onSetDocumentWidth, onSetDefaultDocumentWidth, onToggleAIChat, onToggleTableOfContents, zoomLevel, onZoomIn, onZoomOut, onZoomReset,
    }), [
    aiFeaturesEnabled,
    hasActiveDocument, activeDocumentModified, onSetViewMode, onToggleInspector,
    onToggleDiff, onToggleRawEditor, documentWidth, defaultDocumentWidth, onSetDocumentWidth, onSetDefaultDocumentWidth, onToggleAIChat, onToggleTableOfContents,
    zoomLevel, onZoomIn, onZoomOut, onZoomReset,
    ])

  const settingsCommands = useMemo(() => buildSettingsCommands({
    mcpStatus, recentFolderCount, onOpenSettings, onOpenFeedback, onOpenFolder, onCreateFolder, onRemoveActiveFolder,
    onCheckForUpdates, onInstallMcp, onReloadFolder,
    locale, systemLocale, selectedUiLanguage, onSetUiLanguage, onSetThemeMode,
  }), [
    mcpStatus, recentFolderCount, onOpenSettings, onOpenFeedback,
    onOpenFolder, onCreateFolder, onRemoveActiveFolder,
    onCheckForUpdates, onInstallMcp, onReloadFolder,
    locale, systemLocale, selectedUiLanguage, onSetUiLanguage, onSetThemeMode,
  ])

  const aiCommands = useAiCommands(config)

  const commands = useMemo(() => [
    ...navigationCommands,
    ...documentCommands,
    ...gitCommands,
    ...viewCommands,
    ...settingsCommands,
    ...aiCommands,
  ], [
    navigationCommands, documentCommands, gitCommands, viewCommands,
    settingsCommands, aiCommands,
  ])

  return useMemo(() => localizeCommandActions(commands.filter(command => isDocumentCommand(command.id)), locale), [commands, locale])
}
