import {
  APP_COMMAND_IDS,
  formatShortcutDisplay,
  getAppCommandShortcutDisplay,
} from '../appCommandCatalog'
import { buildEditorFindCommands } from './editorFindCommands'
import { translate, type AppLocale } from '../../lib/i18n'
import type { ImmediateCreateOptions } from '../useDocumentCreation'
import type { CommandAction } from './types'
import {
  RICH_EDITOR_BLOCK_TYPE_DEFINITIONS,
  richEditorBlockTypeName,
  type RichEditorBlockTypeDefinition,
} from '../../utils/richEditorBlockTypes'

interface DocumentCommandsConfig {
  hasActiveDocument: boolean
  hasActiveBuffer?: boolean
  activeTabPath: string | null
  activeFileKind?: 'markdown' | 'text' | 'binary'
  onCreateDocument: (options?: ImmediateCreateOptions) => void
  currentFolderCreateOptions?: ImmediateCreateOptions
  onSave: () => void
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  undoLabel?: string | null
  redoLabel?: string | null
  onFindInDocument?: () => void
  onReplaceInDocument?: () => void
  onPastePlainText: () => void
  onDeleteDocument: (path: string) => void
  onMoveDocumentToFolder?: () => void
  canMoveDocumentToFolder?: boolean
  onTurnCurrentBlockInto?: (target: RichEditorBlockTypeDefinition) => void
  onOpenInNewWindow?: () => void
  onRevealActiveFile?: (path: string) => void
  onCopyActiveFilePath?: (path: string) => void
  onOpenActiveFileExternal?: (path: string) => void
  onRestoreDeletedDocument?: () => void
  canRestoreDeletedDocument?: boolean
  locale?: AppLocale
  onExportDocumentAsPdf?: () => void
}

interface DocumentCommandConfig {
  id: string
  label: string
  keywords: string[]
  enabled: boolean
  execute?: () => void
  shortcut?: string
  path?: string | null
  run?: (path: string) => void
}

function createDocumentCommand(config: DocumentCommandConfig): CommandAction {
  return {
    id: config.id,
    label: config.label,
    group: "Document",
    shortcut: config.shortcut,
    keywords: config.keywords,
    enabled: config.enabled,
    execute: () => {
      if (config.path && config.run) {
        config.run(config.path)
        return
      }
      config.execute?.()
    },
  }
}

function buildCurrentFolderDocumentCommand(config: DocumentCommandsConfig): CommandAction {
  return createDocumentCommand({
    id: "create-document-current-folder",
    label: 'Create new document in current folder',
    keywords: ['new', 'create', 'add', 'folder', 'current'],
    enabled: config.currentFolderCreateOptions !== undefined,
    execute: () => config.onCreateDocument(config.currentFolderCreateOptions),
  })
}

function buildCoreDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: "create-document",
      label: 'New Document',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.fileNewDocument),
      keywords: ['new', 'create', 'add'],
      enabled: true,
      execute: config.onCreateDocument,
    }),
    buildCurrentFolderDocumentCommand(config),
    createDocumentCommand({
      id: "save-document",
      label: 'Save Document',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.fileSave),
      keywords: ['write'],
      enabled: config.hasActiveDocument || Boolean(config.hasActiveBuffer),
      execute: config.onSave,
    }),
    ...buildHistoryDocumentCommands(config),
    createDocumentCommand({
      id: 'paste-plain-text',
      label: 'Paste without formatting',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.editPastePlainText),
      keywords: ['paste', 'plain', 'formatting', 'clipboard', 'match style'],
      enabled: true,
      execute: config.onPastePlainText,
    }),
    ...buildEditorFindCommands(config),
  ]
}

function historyCommandLabel(action: string, label?: string | null): string {
  return [action, label].filter(Boolean).join(' ')
}

function buildHistoryDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: 'undo-action',
      label: historyCommandLabel('Undo', config.undoLabel),
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.editUndo),
      keywords: ['undo', 'revert', 'history'],
      enabled: Boolean(config.canUndo && config.onUndo),
      execute: config.onUndo,
    }),
    createDocumentCommand({
      id: 'redo-action',
      label: historyCommandLabel('Redo', config.redoLabel),
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.editRedo),
      keywords: ['redo', 'repeat', 'history'],
      enabled: Boolean(config.canRedo && config.onRedo),
      execute: config.onRedo,
    }),
  ]
}

function buildPathDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    ...buildDestructiveDocumentCommands(config),
  ]
}

function buildDestructiveDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: "delete-document",
      label: 'Delete File',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.documentDelete),
      keywords: ['delete', 'remove'],
      enabled: config.hasActiveDocument,
      path: config.activeTabPath,
      run: config.onDeleteDocument,
    }),
  ]
}

function buildOptionalDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    ...buildRecoveryCommands(config),
    ...buildFileActionCommands(config),
    ...buildRetargetingCommands(config),
    ...buildPresentationCommands(config),
  ]
}

function buildRecoveryCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: "restore-deleted-document",
      label: 'Restore Deleted File',
      keywords: ['restore', 'deleted', 'undelete', 'git', 'checkout'],
      enabled: !!config.canRestoreDeletedDocument && !!config.onRestoreDeletedDocument,
      execute: () => config.onRestoreDeletedDocument?.(),
    }),
  ]
}

function buildRetargetingCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: "move-document-to-folder",
      label: 'Move document to folder…',
      keywords: ['folder', 'move', 'retarget', 'organize'],
      enabled: config.hasActiveDocument && !!config.onMoveDocumentToFolder && !!config.canMoveDocumentToFolder,
      execute: () => config.onMoveDocumentToFolder?.(),
    }),
  ]
}

function buildFocusedBlockTypeCommands(config: DocumentCommandsConfig): CommandAction[] {
  const locale = config.locale ?? 'en'
  const commandEnabled = config.hasActiveDocument
    && (config.activeFileKind ?? 'markdown') === 'markdown'
    && !!config.onTurnCurrentBlockInto

  return RICH_EDITOR_BLOCK_TYPE_DEFINITIONS.map((target) => createDocumentCommand({
    id: `turn-current-block-into-${target.key}`,
    label: translate(locale, 'command.document.turnCurrentBlockInto', {
      type: richEditorBlockTypeName(locale, target),
    }),
    keywords: [
      'block',
      'convert',
      'current',
      'editor',
      'turn into',
      target.key,
      target.name.toLowerCase(),
      target.type.toLowerCase(),
    ],
    enabled: commandEnabled,
    shortcut: target.key === 'code-block'
      ? formatShortcutDisplay({ display: '⌘⇧`' })
      : undefined,
    execute: () => config.onTurnCurrentBlockInto?.(target),
  }))
}

interface ActivePathCommandConfig {
  enabled: boolean
  id: string
  keywords: string[]
  label: string
  run: (path: string) => void
}

function buildActivePathCommand(config: DocumentCommandsConfig, command: ActivePathCommandConfig): CommandAction {
  return createDocumentCommand({
    id: command.id,
    label: command.label,
    keywords: command.keywords,
    enabled: config.hasActiveDocument && command.enabled,
    path: config.activeTabPath,
    run: command.run,
  })
}

function buildRevealActiveFileCommand(config: DocumentCommandsConfig): CommandAction {
  return buildActivePathCommand(config, {
    id: 'reveal-active-file',
    label: 'Reveal in Finder',
    keywords: ['file', 'folder', 'finder', 'reveal', 'show', 'filesystem'],
    enabled: !!config.onRevealActiveFile,
    run: (path) => config.onRevealActiveFile?.(path),
  })
}

function buildCopyActiveFilePathCommand(config: DocumentCommandsConfig): CommandAction {
  return buildActivePathCommand(config, {
    id: 'copy-active-file-path',
    label: 'Copy File Path',
    keywords: ['file', 'path', 'copy', 'clipboard', 'filesystem'],
    enabled: !!config.onCopyActiveFilePath,
    run: (path) => config.onCopyActiveFilePath?.(path),
  })
}

function buildExportDocumentPdfCommand(config: DocumentCommandsConfig): CommandAction {
  return createDocumentCommand({
    id: "export-document-pdf",
    label: translate(config.locale ?? 'en', 'document.menu.exportPdf'),
    keywords: ['export', 'pdf', 'print', 'share', 'archive'],
    enabled: config.hasActiveDocument && (config.activeFileKind ?? 'markdown') === 'markdown' && !!config.onExportDocumentAsPdf,
    execute: () => config.onExportDocumentAsPdf?.(),
  })
}

function buildOpenActiveFileExternalCommand(config: DocumentCommandsConfig): CommandAction {
  return buildActivePathCommand(config, {
    id: 'open-active-file-external',
    label: 'Open in Default App',
    keywords: ['file', 'open', 'external', 'default', 'attachment'],
    enabled: (config.activeFileKind ?? 'markdown') !== 'markdown' && !!config.onOpenActiveFileExternal,
    run: (path) => config.onOpenActiveFileExternal?.(path),
  })
}

function buildFileActionCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    buildRevealActiveFileCommand(config),
    buildCopyActiveFilePathCommand(config),
    buildExportDocumentPdfCommand(config),
    buildOpenActiveFileExternalCommand(config),
  ]
}

function buildPresentationCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    createDocumentCommand({
      id: 'open-in-new-window',
      label: 'Open in New Window',
      shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.documentOpenInNewWindow),
      keywords: ['window', 'new', 'detach', 'pop', 'external', 'separate'],
      enabled: config.hasActiveDocument,
      execute: () => config.onOpenInNewWindow?.(),
    }),
  ]
}

export function buildDocumentCommands(config: DocumentCommandsConfig): CommandAction[] {
  return [
    ...buildCoreDocumentCommands(config),
    ...buildPathDocumentCommands(config),
    ...buildFocusedBlockTypeCommands(config),
    ...buildOptionalDocumentCommands(config),
  ]
}
