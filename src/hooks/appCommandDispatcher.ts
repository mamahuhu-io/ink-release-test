import type { MutableRefObject } from 'react'
import { isDocumentCommand } from './documentCommandPolicy'
import type { DocumentNavigationFilter } from '../types'
import {
  APP_COMMAND_DEFINITIONS,
  type AppCommandId,
  type AppCommandDefinition,
} from './appCommandCatalog'
import type { ViewMode } from './useViewMode'
import type { DocumentListMultiSelectionCommands } from '../components/document-list/multiSelectionCommands'

export const APP_COMMAND_EVENT_NAME = 'ink:dispatch-command'

export {
  APP_COMMAND_IDS,
  findShortcutCommandId,
  findShortcutCommandIdForEvent,
  isAppCommandId,
  isNativeMenuCommandId,
} from './appCommandCatalog'
export type { AppCommandDefinition, AppCommandId, AppCommandShortcutCombo } from './appCommandCatalog'

export type AppCommandDispatchSource =
  | 'direct'
  | 'renderer-keyboard'
  | 'native-menu'
  | 'app-event'

type SuppressedShortcutSource = Extract<AppCommandDispatchSource, 'renderer-keyboard'>

export interface AppCommandHandlers {
  onEditorMenuCommand?: (command: string) => void
  onToggleSidebar?: () => void
  onRevealActiveFile?: () => void
  onCopyActiveFilePath?: () => void
  onInitializeGit?: () => void
  onOpenFeedback?: () => void
  onOpenFile?: () => void
  onSaveAs?: () => void
  onCloseTab?: () => void
  onSetViewMode: (mode: ViewMode) => void
  onCreateDocument: () => void
  onQuickOpen: () => void
  onSave: () => void
  onOpenSettings: () => void
  onToggleInspector: () => void
  onCommandPalette: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  onDeleteDocument: (path: string) => void
  onFindInDocument?: () => void
  onUndo?: () => void
  onRedo?: () => void
  onReplaceInDocument?: () => void
  onPastePlainText: () => void
  onSearch: () => void
  onToggleRawEditor?: () => void
  onToggleDiff?: () => void
  onToggleAIChat?: () => void
  onToggleTableOfContents?: () => void
  onExportDocumentAsPdf?: () => void
  onGoBack?: () => void
  onGoForward?: () => void
  onCheckForUpdates?: () => void
  onSelectFilter?: (filter: DocumentNavigationFilter) => void
  onOpenFolder?: () => void
  onRemoveActiveFolder?: () => void
  onAddRemote?: () => void
  onCommitPush?: () => void
  onPull?: () => void
  onResolveConflicts?: () => void
  onViewChanges?: () => void
  onInstallMcp?: () => void
  onOpenInNewWindow?: () => void
  onReloadFolder?: () => void
  onRestoreDeletedDocument?: () => void
  activeTabPathRef: MutableRefObject<string | null>
  multiSelectionCommandRef?: MutableRefObject<DocumentListMultiSelectionCommands | null>
}

type SimpleHandlerKey = keyof Pick<
  AppCommandHandlers,
  | 'onToggleSidebar'
  | 'onRevealActiveFile'
  | 'onCopyActiveFilePath'
  | 'onInitializeGit'
  | 'onOpenFeedback'
  | 'onOpenFile'
  | 'onSaveAs'
  | 'onCloseTab'
  | 'onOpenSettings'
  | 'onCheckForUpdates'
  | 'onCreateDocument'
  | 'onQuickOpen'
  | 'onSave'
  | 'onFindInDocument'
  | 'onUndo'
  | 'onRedo'
  | 'onReplaceInDocument'
  | 'onPastePlainText'
  | 'onSearch'
  | 'onToggleRawEditor'
  | 'onToggleDiff'
  | 'onToggleInspector'
  | 'onToggleAIChat'
  | 'onToggleTableOfContents'
  | 'onExportDocumentAsPdf'
  | 'onCommandPalette'
  | 'onZoomIn'
  | 'onZoomOut'
  | 'onZoomReset'
  | 'onGoBack'
  | 'onGoForward'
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
>

type ActiveTabHandlerKey = keyof Pick<
  AppCommandHandlers,
  'onDeleteDocument'
>

type SimpleHandlerExecutor = (handlers: AppCommandHandlers) => void
type ActiveTabHandlerExecutor = (handlers: AppCommandHandlers, path: string) => void

const SIMPLE_HANDLER_EXECUTORS: readonly [SimpleHandlerKey, SimpleHandlerExecutor][] = [
  ['onToggleSidebar', h => h.onToggleSidebar?.()],
  ['onRevealActiveFile', h => h.onRevealActiveFile?.()],
  ['onCopyActiveFilePath', h => h.onCopyActiveFilePath?.()],
  ['onInitializeGit', h => h.onInitializeGit?.()],
  ['onOpenFeedback', h => h.onOpenFeedback?.()],
  ['onOpenFile', (handlers) => handlers.onOpenFile?.()],
  ['onSaveAs', (handlers) => handlers.onSaveAs?.()],
  ['onCloseTab', (handlers) => handlers.onCloseTab?.()],
  ['onOpenSettings', (handlers) => handlers.onOpenSettings()],
  ['onCheckForUpdates', (handlers) => handlers.onCheckForUpdates?.()],
  ['onCreateDocument', (handlers) => handlers.onCreateDocument()],
  ['onQuickOpen', (handlers) => handlers.onQuickOpen()],
  ['onSave', (handlers) => handlers.onSave()],
  ['onFindInDocument', (handlers) => handlers.onFindInDocument?.()],
  ['onUndo', (handlers) => handlers.onUndo?.()],
  ['onRedo', (handlers) => handlers.onRedo?.()],
  ['onReplaceInDocument', (handlers) => handlers.onReplaceInDocument?.()],
  ['onPastePlainText', (handlers) => handlers.onPastePlainText()],
  ['onSearch', (handlers) => handlers.onSearch()],
  ['onToggleRawEditor', (handlers) => handlers.onToggleRawEditor?.()],
  ['onToggleDiff', (handlers) => handlers.onToggleDiff?.()],
  ['onToggleInspector', (handlers) => handlers.onToggleInspector()],
  ['onToggleAIChat', (handlers) => handlers.onToggleAIChat?.()],
  ['onToggleTableOfContents', (handlers) => handlers.onToggleTableOfContents?.()],
  ['onExportDocumentAsPdf', (handlers) => handlers.onExportDocumentAsPdf?.()],
  ['onCommandPalette', (handlers) => handlers.onCommandPalette()],
  ['onZoomIn', (handlers) => handlers.onZoomIn()],
  ['onZoomOut', (handlers) => handlers.onZoomOut()],
  ['onZoomReset', (handlers) => handlers.onZoomReset()],
  ['onGoBack', (handlers) => handlers.onGoBack?.()],
  ['onGoForward', (handlers) => handlers.onGoForward?.()],
  ['onOpenFolder', (handlers) => handlers.onOpenFolder?.()],
  ['onRemoveActiveFolder', (handlers) => handlers.onRemoveActiveFolder?.()],
  ['onAddRemote', (handlers) => handlers.onAddRemote?.()],
  ['onCommitPush', (handlers) => handlers.onCommitPush?.()],
  ['onPull', (handlers) => handlers.onPull?.()],
  ['onResolveConflicts', (handlers) => handlers.onResolveConflicts?.()],
  ['onViewChanges', (handlers) => handlers.onViewChanges?.()],
  ['onInstallMcp', (handlers) => handlers.onInstallMcp?.()],
  ['onReloadFolder', (handlers) => handlers.onReloadFolder?.()],
  ['onOpenInNewWindow', (handlers) => handlers.onOpenInNewWindow?.()],
  ['onRestoreDeletedDocument', (handlers) => handlers.onRestoreDeletedDocument?.()],
]

const ACTIVE_TAB_HANDLER_EXECUTORS: readonly [ActiveTabHandlerKey, ActiveTabHandlerExecutor][] = [
  ['onDeleteDocument', (handlers, path) => handlers.onDeleteDocument(path)],
]

function runSimpleHandler(handler: SimpleHandlerKey, handlers: AppCommandHandlers): void {
  const executor = SIMPLE_HANDLER_EXECUTORS.find(([key]) => key === handler)?.[1]
  executor?.(handlers)
}

function runActiveTabHandler(handler: ActiveTabHandlerKey, handlers: AppCommandHandlers, path: string): void {
  const executor = ACTIVE_TAB_HANDLER_EXECUTORS.find(([key]) => key === handler)?.[1]
  executor?.(handlers, path)
}

const SHORTCUT_ECHO_DEDUPE_WINDOW_MS = 150
let lastCommandDispatch:
  | {
      id: AppCommandId
      source: AppCommandDispatchSource
      timestamp: number
    }
  | null = null

let lastSuppressedShortcutCommand:
  | {
      id: AppCommandId
      source: SuppressedShortcutSource
      timestamp: number
    }
  | null = null

function now(): number {
  return globalThis.performance?.now?.() ?? Date.now()
}

function isShortcutEchoPair(a: AppCommandDispatchSource, b: AppCommandDispatchSource): boolean {
  return (
    (a === 'renderer-keyboard' && b === 'native-menu') ||
    (a === 'native-menu' && b === 'renderer-keyboard')
  )
}

function shouldSuppressDuplicateCommand(
  id: AppCommandId,
  source: AppCommandDispatchSource,
  currentTimestamp: number,
): boolean {
  if (!lastCommandDispatch || lastCommandDispatch.id !== id) return false
  if (!isShortcutEchoPair(source, lastCommandDispatch.source)) return false
  return currentTimestamp - lastCommandDispatch.timestamp <= SHORTCUT_ECHO_DEDUPE_WINDOW_MS
}

function shouldSuppressShortcutEchoAfterKeyboardYield(
  id: AppCommandId,
  source: AppCommandDispatchSource,
  currentTimestamp: number,
): boolean {
  if (source !== 'native-menu') return false
  if (!lastSuppressedShortcutCommand || lastSuppressedShortcutCommand.id !== id) return false
  return currentTimestamp - lastSuppressedShortcutCommand.timestamp <= SHORTCUT_ECHO_DEDUPE_WINDOW_MS
}

function dispatchActiveTabCommand(
  pathRef: MutableRefObject<string | null>,
  handler: (path: string) => void,
): boolean {
  const path = pathRef.current
  if (!path) return false
  handler(path)
  return true
}

function dispatchMultiSelectionCommand(
  selectionRef: MutableRefObject<DocumentListMultiSelectionCommands | null> | undefined,
  handler: ActiveTabHandlerKey,
): boolean | null {
  const selection = selectionRef?.current
  if (!selection || selection.selectedPaths.length <= 1) return null

  if (handler === 'onDeleteDocument') {
    selection.deleteSelected?.()
    return !!selection.deleteSelected
  }

  return false
}

function dispatchDefinition(
  definition: AppCommandDefinition,
  handlers: AppCommandHandlers,
): boolean {
  switch (definition.route.kind) {
    case 'editor':
      handlers.onEditorMenuCommand?.(definition.route.value)
      return Boolean(handlers.onEditorMenuCommand)
    case 'clipboard':
      return document.execCommand(definition.route.value)
    case 'view-mode':
      handlers.onSetViewMode(definition.route.value)
      return true
    case 'filter':
      handlers.onSelectFilter?.(definition.route.value)
      return true
    case 'handler': {
      runSimpleHandler(definition.route.handler as SimpleHandlerKey, handlers)
      return true
    }
    case 'active-tab-handler': {
      const handler = definition.route.handler
      const multiSelectionResult = dispatchMultiSelectionCommand(
        handlers.multiSelectionCommandRef,
        handler as ActiveTabHandlerKey,
      )
      if (multiSelectionResult !== null) {
        return multiSelectionResult
      }

      return dispatchActiveTabCommand(
        handlers.activeTabPathRef,
        (path) => runActiveTabHandler(handler as ActiveTabHandlerKey, handlers, path),
      )
    }
  }
}

export function dispatchAppCommand(id: AppCommandId, handlers: AppCommandHandlers): boolean {
  return executeAppCommand(id, handlers, 'direct')
}

export function executeAppCommand(
  id: AppCommandId,
  handlers: AppCommandHandlers,
  source: AppCommandDispatchSource,
): boolean {
  if (!isDocumentCommand(id)) return false
  const timestamp = now()
  if (shouldSuppressShortcutEchoAfterKeyboardYield(id, source, timestamp)) {
    return false
  }
  if (shouldSuppressDuplicateCommand(id, source, timestamp)) {
    return false
  }

  const definition = Reflect.get(APP_COMMAND_DEFINITIONS, id) as AppCommandDefinition
  const dispatched = dispatchDefinition(definition, handlers)
  if (dispatched) {
    lastCommandDispatch = { id, source, timestamp }
  }
  return dispatched
}

export function recordSuppressedShortcutCommand(
  id: AppCommandId,
  source: SuppressedShortcutSource = 'renderer-keyboard',
): void {
  lastSuppressedShortcutCommand = { id, source, timestamp: now() }
}

export function resetAppCommandDispatchStateForTests(): void {
  lastCommandDispatch = null
  lastSuppressedShortcutCommand = null
}
