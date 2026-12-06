import { useCallback } from 'react'
import { isDocumentCommand } from './documentCommandPolicy'
import { translate } from '../lib/i18n'
import { useAppKeyboard } from './useAppKeyboard'
import { useCommandRegistry } from './useCommandRegistry'
import type { CommandAction } from './useCommandRegistry'
import { useKeyboardNavigation } from './useKeyboardNavigation'
import { useMenuEvents } from './useMenuEvents'
import type { DocumentNavigationFilter } from '../types'
import type { AppCommandsConfig, CommandRegistryConfig, CommandRegistrySelectionState, CommandRegistryCoreActions, CommandRegistryFolderActions, CommandRegistryAiActions, CommandRegistryDocumentActions } from './appCommandsConfig'
import { requestAddRemote } from '../utils/addRemoteEvents'

function aiFeaturesAreEnabled(config: Pick<AppCommandsConfig, 'aiFeaturesEnabled'>): boolean {
  return config.aiFeaturesEnabled !== false
}

function enabledAiChatToggle(config: Pick<AppCommandsConfig, 'aiFeaturesEnabled' | 'onToggleAIChat'>): (() => void) | undefined {
  return aiFeaturesAreEnabled(config) ? config.onToggleAIChat : undefined
}

function createKeyboardActions(
  config: AppCommandsConfig,
): Parameters<typeof useAppKeyboard>[0] {
  return {
    onEditorMenuCommand: config.onEditorMenuCommand,
    onQuickOpen: config.onQuickOpen,
    onCommandPalette: config.onCommandPalette,
    onSearch: config.onSearch,
    onFindInDocument: config.onFindInDocument,
    onReplaceInDocument: config.onReplaceInDocument,
    onPastePlainText: config.onPastePlainText,
    onCreateDocument: config.onCreateDocument,
    onSave: config.onSave,
    onUndo: config.onUndo,
    onRedo: config.onRedo,
    canUndo: config.canUndo,
    canRedo: config.canRedo,
    onOpenSettings: config.onOpenSettings,
    onDeleteDocument: config.onDeleteDocument,
    onSetViewMode: config.onSetViewMode,
    onZoomIn: config.onZoomIn,
    onZoomOut: config.onZoomOut,
    onZoomReset: config.onZoomReset,
    onGoBack: config.onGoBack,
    onGoForward: config.onGoForward,
    onToggleAIChat: enabledAiChatToggle(config),
    onToggleTableOfContents: config.onToggleTableOfContents,
    onToggleRawEditor: config.onToggleRawEditor,
    onToggleInspector: config.onToggleInspector,
    onOpenInNewWindow: config.onOpenInNewWindow,
    activeTabPathRef: config.activeTabPathRef,
    multiSelectionCommandRef: config.multiSelectionCommandRef,
  }
}

function createMenuEventHandlers(
  config: AppCommandsConfig,
  selectFilter: (filter: DocumentNavigationFilter) => void,
  viewChanges: () => void,
): Parameters<typeof useMenuEvents>[0] {
  return {
    ...createMenuEventActionHandlers(config, selectFilter),
    ...createMenuEventFolderHandlers(config, viewChanges),
    ...createMenuEventState(config),
  }
}

function createMenuEventActionHandlers(
  config: AppCommandsConfig,
  selectFilter: (filter: DocumentNavigationFilter) => void,
): Pick<
  Parameters<typeof useMenuEvents>[0],
  | 'onSetViewMode'
  | 'onCreateDocument'
  | 'onQuickOpen'
  | 'onSave'
  | 'onOpenSettings'
  | 'onToggleInspector'
  | 'onCommandPalette'
  | 'onZoomIn'
  | 'onZoomOut'
  | 'onZoomReset'
  | 'onDeleteDocument'
  | 'onFindInDocument'
  | 'onUndo'
  | 'onRedo'
  | 'onReplaceInDocument'
  | 'onPastePlainText'
  | 'onSearch'
  | 'onToggleRawEditor'
  | 'onToggleDiff'
  | 'onToggleAIChat'
  | 'onToggleTableOfContents'
  | 'onExportDocumentAsPdf'
  | 'onGoBack'
  | 'onGoForward'
  | 'onCheckForUpdates'
  | 'onSelectFilter'
> {
  return {
    onSetViewMode: config.onSetViewMode,
    onCreateDocument: config.onCreateDocument,
    onQuickOpen: config.onQuickOpen,
    onSave: config.onSave,
    onOpenSettings: config.onOpenSettings,
    onToggleInspector: config.onToggleInspector,
    onCommandPalette: config.onCommandPalette,
    onZoomIn: config.onZoomIn,
    onZoomOut: config.onZoomOut,
    onZoomReset: config.onZoomReset,
    onDeleteDocument: config.onDeleteDocument,
    onFindInDocument: config.onFindInDocument,
    onUndo: config.onUndo,
    onRedo: config.onRedo,
    onReplaceInDocument: config.onReplaceInDocument,
    onPastePlainText: config.onPastePlainText,
    onSearch: config.onSearch,
    onToggleRawEditor: config.onToggleRawEditor,
    onToggleDiff: config.onToggleDiff,
    onToggleAIChat: enabledAiChatToggle(config),
    onToggleTableOfContents: config.onToggleTableOfContents,
    onExportDocumentAsPdf: config.onExportDocumentAsPdf,
    onGoBack: config.onGoBack,
    onGoForward: config.onGoForward,
    onCheckForUpdates: config.onCheckForUpdates,
    onSelectFilter: selectFilter,
  }
}

function createMenuEventFolderHandlers(
  config: AppCommandsConfig,
  viewChanges: () => void,
): Pick<
  Parameters<typeof useMenuEvents>[0],
  | 'onOpenFolder'
  | 'onRemoveActiveFolder'
  | 'onAddRemote'
  | 'onCommitPush'
  | 'onPull'
  | 'onResolveConflicts'
  | 'onViewChanges'
  | 'onInstallMcp'
  | 'onReloadFolder'
  | 'onOpenInNewWindow'
  | 'onRestoreDeletedDocument'
> {
  return {
    onOpenFolder: config.onOpenFolder,
    onRemoveActiveFolder: config.onRemoveActiveFolder,
    onAddRemote: config.onAddRemote ?? requestAddRemote,
    onCommitPush: config.onCommitPush,
    onPull: config.onPull,
    onResolveConflicts: config.onResolveConflicts,
    onViewChanges: viewChanges,
    onInstallMcp: config.onInstallMcp,
    onReloadFolder: config.onReloadFolder,
    onOpenInNewWindow: config.onOpenInNewWindow,
    onRestoreDeletedDocument: config.onRestoreDeletedDocument,
  }
}

function createMenuEventState(
  config: AppCommandsConfig,
): Pick<
  Parameters<typeof useMenuEvents>[0],
  | 'activeTabPathRef'
  | 'multiSelectionCommandRef'
  | 'activeTabPath'
  | 'modifiedCount'
  | 'hasRestorableDeletedDocument'
  | 'hasNoRemote'
> {
  return {
    activeTabPathRef: config.activeTabPathRef,
    multiSelectionCommandRef: config.multiSelectionCommandRef,
    activeTabPath: config.activeTabPath,
    modifiedCount: config.modifiedCount,
    hasRestorableDeletedDocument: config.canRestoreDeletedDocument,
    hasNoRemote: config.canAddRemote ?? true,
  }
}

function createCommandRegistrySelectionConfig(
  config: AppCommandsConfig,
): CommandRegistrySelectionState {
  return {
    activeDocumentModified: config.activeDocumentModified,
    onZoomIn: config.onZoomIn,
    onZoomOut: config.onZoomOut,
    onZoomReset: config.onZoomReset,
    zoomLevel: config.zoomLevel,
    onSelect: config.onSelect,
    onRenameFolder: config.onRenameFolder,
    onDeleteFolder: config.onDeleteFolder,
    onRevealSelectedFolder: config.onRevealSelectedFolder,
    onCopySelectedFolderPath: config.onCopySelectedFolderPath,
    onGoBack: config.onGoBack,
    onGoForward: config.onGoForward,
    canGoBack: config.canGoBack,
    canGoForward: config.canGoForward,
    selection: config.selection,
  }
}

function createCommandRegistryCoreConfig(
  config: AppCommandsConfig,
): CommandRegistryCoreActions {
  return {
    activeTabPath: config.activeTabPath,
    hasActiveBuffer: config.hasActiveBuffer,
    entries: config.entries,
    modifiedCount: config.modifiedCount,
    onQuickOpen: config.onQuickOpen,
    onCreateDocument: config.onCreateDocument,
    onSave: config.onSave,
    onUndo: config.onUndo,
    onRedo: config.onRedo,
    canUndo: config.canUndo,
    canRedo: config.canRedo,
    undoLabel: config.undoLabel,
    redoLabel: config.redoLabel,
    onOpenSettings: config.onOpenSettings,
    onOpenFeedback: config.onOpenFeedback,
    onDeleteDocument: config.onDeleteDocument,
    onCommitPush: config.onCommitPush,
    onGenerateCommitMessage: config.onGenerateCommitMessage,
    onPull: config.onPull,
    onPullRepository: config.onPullRepository,
    onResolveConflicts: config.onResolveConflicts,
    onSetViewMode: config.onSetViewMode,
    onToggleInspector: config.onToggleInspector,
    onToggleDiff: config.onToggleDiff,
    onToggleRawEditor: config.onToggleRawEditor,
    onFindInDocument: config.onFindInDocument,
    onReplaceInDocument: config.onReplaceInDocument,
    onPastePlainText: config.onPastePlainText,
    onTurnCurrentBlockInto: config.onTurnCurrentBlockInto,
    documentWidth: config.documentWidth,
    defaultDocumentWidth: config.defaultDocumentWidth,
    onSetDocumentWidth: config.onSetDocumentWidth,
    onSetDefaultDocumentWidth: config.onSetDefaultDocumentWidth,
    onToggleAIChat: enabledAiChatToggle(config),
    onToggleTableOfContents: config.onToggleTableOfContents,
  }
}

function createCommandRegistryDocumentRootPreferences(
  config: AppCommandsConfig,
): CommandRegistryFolderActions {
  return {
    onOpenFolder: config.onOpenFolder,
    onCreateFolder: config.onCreateFolder,
    onAddRemote: config.onAddRemote ?? requestAddRemote,
    canAddRemote: config.canAddRemote ?? true,
    gitFeaturesEnabled: config.gitFeaturesEnabled,
    hasGitRepository: config.hasGitRepository,
    gitRepositories: config.gitRepositories,
    onInitializeGit: config.onInitializeGit,
    onCheckForUpdates: config.onCheckForUpdates,
    locale: config.locale,
    systemLocale: config.systemLocale,
    selectedUiLanguage: config.selectedUiLanguage,
    onSetUiLanguage: config.onSetUiLanguage,
    onSetThemeMode: config.onSetThemeMode,
    onRemoveActiveFolder: config.onRemoveActiveFolder,
    recentFolderCount: config.recentFolderCount,
    onReloadFolder: config.onReloadFolder,
    onOpenInNewWindow: config.onOpenInNewWindow,
    onRevealActiveFile: config.onRevealActiveFile,
    onCopyActiveFilePath: config.onCopyActiveFilePath,
    onOpenActiveFileExternal: config.onOpenActiveFileExternal,
    onRestoreDeletedDocument: config.onRestoreDeletedDocument,
    canRestoreDeletedDocument: config.canRestoreDeletedDocument,
  }
}

function createCommandRegistryAiConfig(
  config: AppCommandsConfig,
): CommandRegistryAiActions {
  const aiFeaturesEnabled = aiFeaturesAreEnabled(config)
  const sharedConfig = {
    aiFeaturesEnabled,
    mcpStatus: config.mcpStatus,
    onInstallMcp: config.onInstallMcp,
  }

  if (!aiFeaturesEnabled) return sharedConfig

  return {
    ...sharedConfig,
    aiAgentsStatus: config.aiAgentsStatus,
    aiGuidanceStatus: config.aiGuidanceStatus,
    onOpenAiAgents: config.onOpenAiAgents,
    onRestoreAiGuidance: config.onRestoreAiGuidance,
    onSetDefaultAiAgent: config.onSetDefaultAiAgent,
    selectedAiAgent: config.selectedAiAgent,
    onCycleDefaultAiAgent: config.onCycleDefaultAiAgent,
    selectedAiAgentLabel: config.selectedAiAgentLabel,
  }
}

function createCommandRegistryDocumentConfig(
  config: AppCommandsConfig,
): CommandRegistryDocumentActions {
  return {
    onMoveDocumentToFolder: config.onMoveDocumentToFolder,
    canMoveDocumentToFolder: config.canMoveDocumentToFolder,
    onExportDocumentAsPdf: config.onExportDocumentAsPdf,
  }
}

function createCommandRegistryConfig(config: AppCommandsConfig): CommandRegistryConfig {
  return {
    ...createCommandRegistryCoreConfig(config),
    ...createCommandRegistrySelectionConfig(config),
    ...createCommandRegistryDocumentRootPreferences(config),
    ...createCommandRegistryAiConfig(config),
    ...createCommandRegistryDocumentConfig(config),
  }
}

/** Sets up keyboard shortcuts, command registry, menu events, and keyboard navigation. */
export function useAppCommands(config: AppCommandsConfig): CommandAction[] {
  const { onSelect } = config

  const selectFilter = useCallback((filter: DocumentNavigationFilter) => {
    onSelect({ kind: 'filter', filter })
  }, [onSelect])

  const viewChanges = useCallback(() => {
    onSelect({ kind: 'filter', filter: 'changes' })
  }, [onSelect])

  const keyboardActions = createKeyboardActions(config)
  const menuEventHandlers = createMenuEventHandlers(config, selectFilter, viewChanges)

  useAppKeyboard({ ...keyboardActions, onOpenFile: config.onOpenFile, onSaveAs: config.onSaveAs, onCloseTab: config.onCloseTab })

  useMenuEvents({ ...menuEventHandlers, onEditorMenuCommand: config.onEditorMenuCommand, onToggleSidebar: config.onToggleSidebar, onRevealActiveFile: () => { if (config.activeTabPath) config.onRevealActiveFile?.(config.activeTabPath) }, onCopyActiveFilePath: () => { if (config.activeTabPath) config.onCopyActiveFilePath?.(config.activeTabPath) }, onInitializeGit: config.onInitializeGit, onOpenFeedback: config.onOpenFeedback, menuContext: config.menuContext, locale: config.locale, onOpenFile: config.onOpenFile, onSaveAs: config.onSaveAs, onCloseTab: config.onCloseTab })

  const commands = useCommandRegistry(createCommandRegistryConfig(config))

  useKeyboardNavigation({
    activeTabPath: config.activeTabPath,
    visibleDocumentsRef: config.visibleDocumentsRef,
    onReplaceActiveTab: config.onReplaceActiveTab,
    onSelectDocument: config.onSelectDocument,
  })

  const documentCommands: CommandAction[] = [
    { id: 'file-open-document', label: translate(config.locale ?? 'en', 'document.open'), group: 'Navigation', shortcut: '⌘O', enabled: true, execute: () => config.onOpenFile?.() },
    { id: 'file-save-as', label: translate(config.locale ?? 'en', 'document.saveAs'), group: "Document", shortcut: '⇧⌘S', enabled: !!config.activeTabPath || Boolean(config.hasActiveBuffer), execute: () => config.onSaveAs?.() },
    { id: 'file-close-tab', label: translate(config.locale ?? 'en', 'document.closeTab'), group: "Document", shortcut: '⌘W', enabled: !!config.activeTabPath || Boolean(config.hasActiveBuffer), execute: () => config.onCloseTab?.() },
  ]
  return [...documentCommands, ...commands.filter(command => isDocumentCommand(command.id))]
}
