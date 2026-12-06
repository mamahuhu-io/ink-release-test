import { APP_COMMAND_IDS, getAppCommandShortcutDisplay } from '../appCommandCatalog'
import type { CommandAction } from './types'
import type { ViewMode } from '../useViewMode'
import type { DocumentWidthMode } from '../../types'
import { requestNewAiChat } from '../../utils/aiPromptBridge'
import { DEFAULT_DOCUMENT_WIDTH_MODE } from '../../utils/documentWidth'

const DOCUMENT_WIDTH_COMMAND_LABELS: Record<DocumentWidthMode, string> = {
  normal: 'Use normal document width',
  wide: 'Use wide document width',
}

const DEFAULT_DOCUMENT_WIDTH_COMMAND_LABELS: Record<DocumentWidthMode, string> = {
  normal: 'Use normal document width by default',
  wide: 'Use wide document width by default',
}

const noop = () => {}

interface ViewCommandsConfig {
  aiFeaturesEnabled?: boolean
  hasActiveDocument: boolean
  activeDocumentModified: boolean
  onSetViewMode: (mode: ViewMode) => void
  onToggleInspector: () => void
  onToggleDiff?: () => void
  onToggleRawEditor?: () => void
  documentWidth?: DocumentWidthMode
  defaultDocumentWidth?: DocumentWidthMode
  onSetDocumentWidth?: (mode: DocumentWidthMode) => void
  onSetDefaultDocumentWidth?: (mode: DocumentWidthMode) => void
  onToggleAIChat?: () => void
  onToggleTableOfContents?: () => void
  zoomLevel: number
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
}

function buildSetDocumentWidthCommand(
  mode: DocumentWidthMode,
  activeMode: DocumentWidthMode,
  hasActiveDocument: boolean,
  onSetDocumentWidth?: (mode: DocumentWidthMode) => void,
): CommandAction {
  return {
    id: `set-document-width-${mode}`,
    label: Reflect.get(DOCUMENT_WIDTH_COMMAND_LABELS, mode) as string,
    group: 'View',
    keywords: ['layout', 'note', 'column', 'width', mode, 'reading'],
    enabled: hasActiveDocument && Boolean(onSetDocumentWidth) && activeMode !== mode,
    execute: onSetDocumentWidth ? () => onSetDocumentWidth(mode) : noop,
  }
}

function buildSetDefaultDocumentWidthCommand(
  mode: DocumentWidthMode,
  defaultMode: DocumentWidthMode,
  onSetDefaultDocumentWidth?: (mode: DocumentWidthMode) => void,
): CommandAction {
  return {
    id: `set-default-document-width-${mode}`,
    label: Reflect.get(DEFAULT_DOCUMENT_WIDTH_COMMAND_LABELS, mode) as string,
    group: 'View',
    keywords: ['layout', 'note', 'column', 'width', mode, 'default', 'reading'],
    enabled: Boolean(onSetDefaultDocumentWidth) && defaultMode !== mode,
    execute: onSetDefaultDocumentWidth ? () => onSetDefaultDocumentWidth(mode) : noop,
  }
}

function buildToggleTableOfContentsCommand(
  hasActiveDocument: boolean,
  onToggleTableOfContents?: () => void,
): CommandAction {
  return {
    id: 'toggle-table-of-contents',
    label: 'Toggle Table of Contents',
    group: 'View',
    shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewToggleTableOfContents),
    keywords: ['toc', 'outline', 'headings', 'contents', 'panel'],
    enabled: hasActiveDocument && !!onToggleTableOfContents,
    execute: () => onToggleTableOfContents?.(),
  }
}

function buildAiViewCommands(
  aiFeaturesEnabled: boolean,
  onToggleAIChat?: () => void,
): CommandAction[] {
  if (!aiFeaturesEnabled) return []

  return [
    { id: 'toggle-ai-panel', label: 'Toggle AI Panel', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewToggleAiChat), keywords: ['ai', 'agent', 'chat', 'assistant', 'contextual'], enabled: true, execute: () => onToggleAIChat?.() },
    { id: 'new-ai-chat', label: 'New AI chat', group: 'View', keywords: ['ai', 'agent', 'chat', 'assistant', 'new', 'fresh', 'conversation', 'reset'], enabled: true, execute: requestNewAiChat },
  ]
}

export function buildViewCommands(config: ViewCommandsConfig): CommandAction[] {
  const {
    aiFeaturesEnabled = true,
    hasActiveDocument, activeDocumentModified,
    onSetViewMode, onToggleInspector, onToggleDiff, onToggleRawEditor,
    documentWidth = DEFAULT_DOCUMENT_WIDTH_MODE, defaultDocumentWidth = DEFAULT_DOCUMENT_WIDTH_MODE,
    onSetDocumentWidth, onSetDefaultDocumentWidth, onToggleAIChat, onToggleTableOfContents,
    zoomLevel, onZoomIn, onZoomOut, onZoomReset,
    } = config

  const aiCommands = buildAiViewCommands(aiFeaturesEnabled, onToggleAIChat)

  return [
    { id: 'view-editor', label: 'Editor Only', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewEditorOnly), keywords: ['layout', 'focus'], enabled: true, execute: () => onSetViewMode('editor-only') },
    { id: 'view-editor-list', label: 'Editor + List', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewEditorList), keywords: ['layout'], enabled: true, execute: () => onSetViewMode('editor-list') },
    { id: 'view-all', label: 'Full Layout', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewAll), keywords: ['layout', 'sidebar'], enabled: true, execute: () => onSetViewMode('all') },
    { id: 'toggle-inspector', label: 'Toggle Document History', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewToggleDocumentHistory), keywords: ['history', 'document', 'panel', 'right', 'sidebar'], enabled: true, execute: onToggleInspector },
    { id: 'toggle-diff', label: 'Toggle Diff Mode', group: 'View', keywords: ['diff', 'changes', 'git', 'compare', 'version'], enabled: hasActiveDocument && activeDocumentModified, execute: () => onToggleDiff?.() },
    { id: 'toggle-raw-editor', label: 'Toggle Raw Editor', group: 'View', keywords: ['raw', 'source', 'markdown', 'frontmatter', 'code', 'textarea'], enabled: hasActiveDocument && !!onToggleRawEditor, execute: () => onToggleRawEditor?.() },
    buildSetDocumentWidthCommand('normal', documentWidth, hasActiveDocument, onSetDocumentWidth),
    buildSetDocumentWidthCommand('wide', documentWidth, hasActiveDocument, onSetDocumentWidth),
    buildSetDefaultDocumentWidthCommand('normal', defaultDocumentWidth, onSetDefaultDocumentWidth),
    buildSetDefaultDocumentWidthCommand('wide', defaultDocumentWidth, onSetDefaultDocumentWidth),
    ...aiCommands,
    buildToggleTableOfContentsCommand(hasActiveDocument, onToggleTableOfContents),
    { id: 'zoom-in', label: `Zoom In (${zoomLevel}%)`, group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewZoomIn), keywords: ['zoom', 'bigger', 'larger', 'scale'], enabled: zoomLevel < 150, execute: onZoomIn },
    { id: 'zoom-out', label: `Zoom Out (${zoomLevel}%)`, group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewZoomOut), keywords: ['zoom', 'smaller', 'scale'], enabled: zoomLevel > 80, execute: onZoomOut },
    { id: 'zoom-reset', label: 'Reset Zoom', group: 'View', shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.viewZoomReset), keywords: ['zoom', 'actual', 'default', '100'], enabled: zoomLevel !== 100, execute: onZoomReset },
  ]
}
