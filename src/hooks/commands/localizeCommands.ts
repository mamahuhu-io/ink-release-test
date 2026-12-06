import { createTranslator, type AppLocale, type TranslationKey } from '../../lib/i18n'
import type { CommandAction, CommandGroup } from './types'

type Translate = ReturnType<typeof createTranslator>

const GROUP_LABEL_KEYS = {
  Navigation: 'command.group.navigation',
  Document: 'document.actions',
  Git: 'command.group.git',
  View: 'command.group.view',
  Settings: 'command.group.settings',
} satisfies Record<CommandGroup, TranslationKey>

const STATIC_LABEL_KEYS: Partial<Record<string, TranslationKey>> = {
  "search-files": 'document.searchFiles',
  'go-all': 'document.files',
  'go-changes': 'command.navigation.goChanges',
  'go-pulse': 'command.navigation.goHistory',
  'go-back': 'command.navigation.goBack',
  'go-forward': 'command.navigation.goForward',
  'rename-folder': 'command.navigation.renameFolder',
  'delete-folder': 'command.navigation.deleteFolder',
  "create-document": 'document.new',
  "create-document-current-folder": 'document.command.newInFolder',
  "save-document": 'menu.file.save',
  'paste-plain-text': 'command.document.pastePlainText',
  "find-in-document": 'editor.find.findLabel',
  "replace-in-document": 'editor.find.replaceLabel',
  "delete-document": 'document.delete',
  "restore-deleted-document": 'document.menu.restore',
  "move-document-to-folder": 'document.command.moveToFolder',
  "export-document-pdf": 'document.menu.exportPdf',
  'open-in-new-window': 'command.document.openNewWindow',
  'initialize-git': 'command.git.initialize',
  'commit-push': 'command.git.commitPush',
  'generate-commit-message': 'command.git.generateCommitMessage',
  'add-remote': 'command.git.addRemote',
  'git-pull': 'command.git.pull',
  'resolve-conflicts': 'command.git.resolveConflicts',
  'view-changes': 'command.git.viewChanges',
  'view-editor': 'command.view.editorOnly',
  'view-editor-list': 'document.command.editorWithList',
  'view-all': 'command.view.fullLayout',
  'toggle-inspector': 'document.command.toggleHistory',
  'toggle-diff': 'command.view.toggleDiff',
  'toggle-raw-editor': 'command.view.toggleRaw',
  "set-document-width-normal": 'document.command.widthNormal',
  "set-document-width-wide": 'document.command.widthWide',
  "set-default-document-width-normal": 'document.command.defaultWidthNormal',
  "set-default-document-width-wide": 'document.command.defaultWidthWide',
  'toggle-ai-panel': 'command.view.toggleAiPanel',
  'new-ai-chat': 'command.view.newAiChat',
  'zoom-reset': 'command.view.resetZoom',
  'create-folder': 'command.settings.createFolder',
  'open-folder': 'command.settings.openFolder',
  'remove-folder': 'command.settings.removeFolder',
  'reload-folder': 'command.settings.reloadFolder',
  'use-light-mode': 'command.settings.useLightMode',
  'use-dark-mode': 'command.settings.useDarkMode',
  'use-system-theme-mode': 'command.settings.useSystemTheme',
  'toggle-gitignored-files-visibility': 'command.settings.toggleGitignoredFilesVisibility',
  'open-ai-agents': 'command.ai.openAgents',
  'restore-ai-guidance': 'command.ai.restoreGuidance',
}

function stripKnownPrefix(label: string, prefix: string): string {
  if (!label.startsWith(prefix)) return label
  return label.slice(prefix.length)
}

function parenthesizedSuffix(label: string): string | null {
  return label.match(/\(([^)]+)\)$/)?.[1] ?? null
}

function localizeUndoRedoCommand(command: CommandAction, t: Translate): string | null {
  if (command.id === 'undo-action') {
    const action = stripKnownPrefix(command.label, 'Undo ')
    return action && action !== command.label
      ? t('command.document.undoAction', { action })
      : t('command.document.undo')
  }

  if (command.id === 'redo-action') {
    const action = stripKnownPrefix(command.label, 'Redo ')
    return action && action !== command.label
      ? t('command.document.redoAction', { action })
      : t('command.document.redo')
  }

  return null
}

function localizeDocumentStateCommand(command: CommandAction, t: Translate): string | null {
  return localizeUndoRedoCommand(command, t)
}

type CommandLocalizer = (command: CommandAction, t: Translate) => string
type NullableCommandLocalizer = (command: CommandAction, t: Translate) => string | null

const VIEW_STATE_LOCALIZERS: readonly [string, CommandLocalizer][] = [
  ['zoom-in', (command, t) =>
    t('command.view.zoomIn', { zoom: parenthesizedSuffix(command.label)?.replace('%', '') ?? '' })],
  ['zoom-out', (command, t) =>
    t('command.view.zoomOut', { zoom: parenthesizedSuffix(command.label)?.replace('%', '') ?? '' })],
]

function localizeViewStateCommand(command: CommandAction, t: Translate): string | null {
  return VIEW_STATE_LOCALIZERS.find(([id]) => id === command.id)?.[1](command, t) ?? null
}

function localizeSettingsStateCommand(command: CommandAction, t: Translate): string | null {
  if (command.id === 'install-mcp') {
    return t(command.label === 'Manage External AI Tools…'
      ? 'command.settings.manageExternalAi'
      : 'command.settings.setupExternalAi')
  }

  if (command.id === 'switch-default-ai-agent') {
    const agent = parenthesizedSuffix(command.label)
    return agent
      ? t('command.ai.switchDefaultWithAgent', { agent })
      : t('command.ai.switchDefault')
  }

  if (command.id.startsWith('switch-ai-agent-')) {
    return t('command.ai.switchToAgent', {
      agent: stripKnownPrefix(command.label, 'Switch AI Agent to '),
    })
  }

  return null
}

function localizeGitStateCommand(command: CommandAction, t: Translate): string | null {
  if (command.id.startsWith('git-pull-')) {
    return t('command.git.pullRepository', {
      repository: stripKnownPrefix(command.label, 'Pull from Remote: '),
    })
  }

  return null
}

export function localizeCommandGroup(group: CommandGroup, locale: AppLocale = 'en'): string {
  return createTranslator(locale)(Reflect.get(GROUP_LABEL_KEYS, group) as keyof ReturnType<typeof createTranslator> extends never ? never : Parameters<ReturnType<typeof createTranslator>>[0])
}

const DYNAMIC_COMMAND_LOCALIZERS: readonly NullableCommandLocalizer[] = [
  localizeDocumentStateCommand,
  localizeViewStateCommand,
  localizeSettingsStateCommand,
  localizeGitStateCommand,
]

function localizeDynamicCommand(command: CommandAction, t: Translate): string | null {
  for (const localize of DYNAMIC_COMMAND_LOCALIZERS) {
    const label = localize(command, t)
    if (label) return label
  }
  return null
}

function localizeCommandAction(command: CommandAction, t: Translate): CommandAction {
  const key = STATIC_LABEL_KEYS[command.id]
  const label = key ? t(key) : localizeDynamicCommand(command, t) ?? command.label
  return label === command.label ? command : { ...command, label }
}

export function localizeCommandActions(commands: CommandAction[], locale: AppLocale = 'en'): CommandAction[] {
  const t = createTranslator(locale)
  return commands.map((command) => localizeCommandAction(command, t))
}
