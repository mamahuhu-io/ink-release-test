import { useSyncExternalStore } from 'react'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { getAppCommandMenuSections, getAppMenuItems } from './appCommandCatalog'

export interface EditorMenuState {
  renameAvailable?: boolean
  rich: boolean
  source: boolean
  sourceAvailable: boolean
  outline: boolean
  outlineAvailable: boolean
  diff: boolean
  exportAvailable: boolean
}

export interface DocumentMenuContext {
  hasBuffer?: boolean
  editor?: EditorMenuState
  sidebar: boolean
  history: boolean
  ai: boolean
  aiEnabled: boolean
  gitEnabled: boolean
  isGit: boolean
  canGoBack: boolean
  canGoForward: boolean
}

export interface DocumentMenuSnapshot {
  labels: Record<string, string>
  enabled: Record<string, boolean>
  checked: Record<string, boolean>
}

const emptySnapshot: DocumentMenuSnapshot = { labels: {}, enabled: {}, checked: {} }
let snapshot = emptySnapshot
const listeners = new Set<() => void>()
export function publishDocumentMenuState(next: DocumentMenuSnapshot) {
  snapshot = next
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useDocumentMenuState() {
  return useSyncExternalStore(subscribe, () => snapshot, () => emptySnapshot)
}

function collectMenuLabels(locale: AppLocale, hasRichDocument: boolean) {
  const t = createTranslator(locale)
  const menus = getAppCommandMenuSections(t)
  const labels: Record<string, string> = { 'menu-Window': t('menu.window') }
  const enabled: Record<string, boolean> = {}
  for (const section of menus) labels[section.id] = section.label
  const items = [...menus.flatMap(section => section.items), ...getAppMenuItems(t)]
  for (const item of items) {
    if (item.kind === 'separator') continue
    labels[item.menuItemId] = item.label
    enabled[item.menuItemId] = item.enabled ?? true
    if (item.commandId.startsWith('paragraph-') || item.commandId.startsWith('format-')) {
      enabled[item.menuItemId] = hasRichDocument
    }
  }
  return { labels, enabled }
}

function applyFileAvailability(
  enabled: Record<string, boolean>, hasDocument: boolean, editor?: EditorMenuState,
) {
  Object.assign(enabled, Object.fromEntries(['file-save', 'file-save-as', 'file-close-tab', 'file-reveal', 'file-copy-path', "document-delete", "document-open-in-new-window"].map(id => [id, hasDocument])))
  enabled['file-rename'] = hasDocument && Boolean(editor?.renameAvailable)
}

function hasTextEditor(editor?: EditorMenuState): boolean {
  return Boolean(editor && (editor.rich || editor.source || editor.sourceAvailable))
}

function applyTextAvailability(
  enabled: Record<string, boolean>, hasDocument: boolean, context?: DocumentMenuContext,
) {
  if (!context) return
  const canSaveText = (hasDocument || Boolean(context.hasBuffer)) && hasTextEditor(context.editor)
  enabled['file-save'] = canSaveText
  enabled['file-save-as'] = canSaveText
}

function applyEditorAvailability(
  enabled: Record<string, boolean>, hasDocument: boolean, editor?: EditorMenuState,
) {
  enabled["document-export-pdf"] = hasDocument && Boolean(editor?.exportAvailable)
  enabled['edit-toggle-raw-editor'] = hasDocument && Boolean(editor?.sourceAvailable)
  enabled['view-toggle-table-of-contents'] = hasDocument && Boolean(editor?.outlineAvailable)
}

function applyNavigationAvailability(enabled: Record<string, boolean>, context?: DocumentMenuContext) {
  const aiEnabled = context?.aiEnabled ?? false
  enabled['view-toggle-ai-chat'] = aiEnabled
  enabled['ai-install-mcp'] = aiEnabled
  enabled['view-go-back'] = context?.canGoBack ?? false
  enabled['view-go-forward'] = context?.canGoForward ?? false
}

function applyGitAvailability(
  enabled: Record<string, boolean>, hasDocument: boolean, context?: DocumentMenuContext,
) {
  const gitAvailable = Boolean(context?.gitEnabled && context.isGit)
  Object.assign(enabled, Object.fromEntries(['git-commit-push', 'git-pull', 'git-resolve-conflicts', 'git-view-changes', 'git-add-remote', 'edit-toggle-diff', "document-restore-deleted"].map(id => [id, gitAvailable])))
  enabled['view-toggle-document-history'] = hasDocument && gitAvailable
  enabled['edit-toggle-diff'] &&= hasDocument
  enabled['git-initialize'] = Boolean(context?.gitEnabled && !context.isGit)
}

function contextCheckedState(context?: DocumentMenuContext) {
  return {
    'view-toggle-sidebar': context?.sidebar ?? false,
    'view-toggle-document-history': context?.history ?? false,
    'view-toggle-ai-chat': context?.ai ?? false,
  }
}

function editorCheckedState(editor?: EditorMenuState) {
  return {
    'edit-toggle-raw-editor': editor?.source ?? false,
    'view-toggle-table-of-contents': editor?.outline ?? false,
    'edit-toggle-diff': editor?.diff ?? false,
  }
}

export function buildDocumentMenuState(
  locale: AppLocale,
  hasDocument: boolean,
  context: DocumentMenuContext | undefined,
): DocumentMenuSnapshot {
  const editor = context?.editor
  const hasEditor = hasDocument || Boolean(context?.hasBuffer)
  const { labels, enabled } = collectMenuLabels(locale, hasEditor && Boolean(editor?.rich))
  applyFileAvailability(enabled, hasDocument, editor)
  applyTextAvailability(enabled, hasDocument, context)
  applyEditorAvailability(enabled, hasDocument, editor)
  enabled['file-close-tab'] = hasEditor
  enabled['edit-toggle-raw-editor'] = hasEditor && Boolean(editor?.sourceAvailable)
  applyNavigationAvailability(enabled, context)
  applyGitAvailability(enabled, hasDocument, context)
  return { labels, enabled, checked: { ...contextCheckedState(context), ...editorCheckedState(editor) } }
}
