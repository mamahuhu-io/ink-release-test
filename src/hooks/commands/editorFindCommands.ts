import { APP_COMMAND_IDS, getAppCommandShortcutDisplay } from '../appCommandCatalog'
import type { CommandAction } from './types'

interface EditorFindCommandsConfig {
  activeFileKind?: 'markdown' | 'text' | 'binary'
  hasActiveDocument: boolean
  onFindInDocument?: () => void
  onReplaceInDocument?: () => void
}

interface EditorFindCommandConfig {
  execute?: () => void
  id: string
  keywords: string[]
  label: string
  shortcut?: string
  searchEnabled: boolean
}

const noop = () => {}

function canSearchCurrentDocument(config: EditorFindCommandsConfig): boolean {
  const activeFileKind = config.activeFileKind ?? 'markdown'
  return config.hasActiveDocument && activeFileKind !== 'binary'
}

function createEditorFindCommand(config: EditorFindCommandConfig): CommandAction {
  return {
    id: config.id,
    label: config.label,
    group: "Document",
    shortcut: config.shortcut,
    keywords: config.keywords,
    enabled: config.searchEnabled && !!config.execute,
    execute: config.execute ?? noop,
  }
}

export function buildEditorFindCommands(config: EditorFindCommandsConfig): CommandAction[] {
  const searchEnabled = canSearchCurrentDocument(config)

  return [
    createEditorFindCommand({
      id: "find-in-document",
      label: 'Find in Document',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.editFindInDocument),
      keywords: ['find', 'search', 'current', 'editor'],
      searchEnabled,
      execute: config.onFindInDocument,
    }),
    createEditorFindCommand({
      id: "replace-in-document",
      label: 'Replace in Document',
      keywords: ['find', 'replace', 'regex', 'current', 'editor'],
      searchEnabled,
      execute: config.onReplaceInDocument,
    }),
  ]
}
