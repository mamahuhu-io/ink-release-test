import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowSquareOut,
  ClipboardText,
  FilePdf,
  FolderOpen,
  GitBranch,
  PencilSimple,
  Trash,
  type Icon,
} from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { APP_COMMAND_IDS, getAppCommandShortcutDisplay } from '../../hooks/appCommandCatalog'
import { translate, type AppLocale } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import type { FileEntry } from '../../types'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import type { DocumentListContextMenuState } from './DocumentListContextMenu'
import { getContextMenuPositionStyle } from '../contextMenuPosition'

interface DocumentListContextMenuItem {
  destructive?: boolean
  icon: Icon
  iconWeight?: 'bold' | 'fill' | 'regular'
  label: string
  onSelect: () => void
  shortcut?: string
}

type SelectContextAction = (action: string, run: () => void) => void

interface DocumentListContextMenuNodeProps {
  ctxMenu: DocumentListContextMenuState | null
  ctxMenuRef: RefObject<HTMLDivElement | null>
  locale: AppLocale
  onOpenInNewWindow?: (entry: FileEntry) => void
  onRequestRename?: (entry: FileEntry) => void
  onDeletePaths?: (paths: string[]) => void
  onExportPdf?: (entry: FileEntry) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  canCopyGitUrl?: (entry: FileEntry) => boolean
  onCopyGitUrl?: (entry: FileEntry) => void
  onClose: () => void
}

type BuildContextMenuItemsParams = Pick<
  DocumentListContextMenuNodeProps,
  | 'locale'
  | 'onOpenInNewWindow'
  | 'onRequestRename'
  | 'onDeletePaths'
  | 'onExportPdf'
  | 'onRevealFile'
  | 'onCopyFilePath'
  | 'canCopyGitUrl'
  | 'onCopyGitUrl'
>

function openWindowItem(
  entry: FileEntry,
  locale: AppLocale,
  onOpenInNewWindow: ((entry: FileEntry) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onOpenInNewWindow) return []
  return [{
    icon: ArrowSquareOut,
    label: translate(locale, 'command.document.openNewWindow'),
    onSelect: () => { selectAction('open_new_window', () => { onOpenInNewWindow(entry); }); },
    shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.documentOpenInNewWindow),
  }]
}





function renameItem(
  entry: FileEntry,
  locale: AppLocale,
  onRequestRename: ((entry: FileEntry) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onRequestRename || !isMarkdownEntry(entry)) return []
  return [{
    icon: PencilSimple,
    label: translate(locale, "documentList.context.renameDocument"),
    onSelect: () => { selectAction('rename_filename', () => { onRequestRename(entry); }); },
  }]
}



function revealFileItem(
  entry: FileEntry,
  locale: AppLocale,
  onRevealFile: ((path: string) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onRevealFile) return []
  return [{
    icon: FolderOpen,
    label: translate(locale, 'editor.toolbar.revealFile'),
    onSelect: () => { selectAction('reveal_file', () => { onRevealFile(entry.path); }); },
  }]
}

function copyFilePathItem(
  entry: FileEntry,
  locale: AppLocale,
  onCopyFilePath: ((path: string) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onCopyFilePath) return []
  return [{
    icon: ClipboardText,
    label: translate(locale, 'editor.toolbar.copyFilePath'),
    onSelect: () => { selectAction('copy_file_path', () => { onCopyFilePath(entry.path); }); },
  }]
}

function copyGitUrlItem(
  entry: FileEntry,
  locale: AppLocale,
  canCopyGitUrl: ((entry: FileEntry) => boolean) | undefined,
  onCopyGitUrl: ((entry: FileEntry) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onCopyGitUrl || !canCopyGitUrl?.(entry)) return []
  return [{
    icon: GitBranch,
    label: translate(locale, "editor.toolbar.copyDocumentGitUrl"),
    onSelect: () => { selectAction('copy_git_url', () => { onCopyGitUrl(entry); }); },
  }]
}

function exportPdfItem(
  entry: FileEntry,
  locale: AppLocale,
  onExportPdf: ((entry: FileEntry) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onExportPdf || !isMarkdownEntry(entry)) return []
  return [{
    icon: FilePdf,
    label: translate(locale, 'document.menu.exportPdf'),
    onSelect: () => { selectAction('export_pdf', () => { onExportPdf(entry); }); },
    shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.documentExportPdf),
  }]
}



function deleteItem(
  entry: FileEntry,
  locale: AppLocale,
  onDeletePaths: ((paths: string[]) => void) | undefined,
  selectAction: SelectContextAction,
) {
  if (!onDeletePaths) return []
  return [{
    destructive: true,
    icon: Trash,
    label: translate(locale, 'editor.toolbar.delete'),
    onSelect: () => { selectAction('delete', () => { onDeletePaths([entry.path]); }); },
    shortcut: getAppCommandShortcutDisplay(APP_COMMAND_IDS.documentDelete),
  }]
}

function buildContextMenuItems(
  props: BuildContextMenuItemsParams,
  entry: FileEntry,
  selectAction: SelectContextAction,
): DocumentListContextMenuItem[] {
  return [
    ...openWindowItem(entry, props.locale, props.onOpenInNewWindow, selectAction),
    ...renameItem(entry, props.locale, props.onRequestRename, selectAction),
    ...revealFileItem(entry, props.locale, props.onRevealFile, selectAction),
    ...copyFilePathItem(entry, props.locale, props.onCopyFilePath, selectAction),
    ...copyGitUrlItem(entry, props.locale, props.canCopyGitUrl, props.onCopyGitUrl, selectAction),
    ...exportPdfItem(entry, props.locale, props.onExportPdf, selectAction),
    ...deleteItem(entry, props.locale, props.onDeletePaths, selectAction),
  ]
}

function DocumentListContextMenuButton({ item }: { item: DocumentListContextMenuItem }) {
  const IconComponent = item.icon
  return (
    <Button
      type="button"
      variant="ghost"
      className={`flex h-auto w-full cursor-default items-center justify-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground ${item.destructive ? 'text-destructive hover:text-destructive' : ''}`}
      onClick={item.onSelect}
    >
      <IconComponent size={16} weight={item.iconWeight} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
      {item.shortcut && <span className="ml-4 shrink-0 text-xs text-muted-foreground">{item.shortcut}</span>}
    </Button>
  )
}

export function DocumentListContextMenuNode(props: DocumentListContextMenuNodeProps) {
  const {
    ctxMenu,
    ctxMenuRef,
    locale,
    onOpenInNewWindow,
    onRequestRename,
    onDeletePaths,
    onExportPdf,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
    onClose,
  } = props

  if (!ctxMenu) return null

  const { entry } = ctxMenu
  const selectAction = (action: string, run: () => void) => {
    trackEvent('note_item_context_menu_action', { action })
    onClose()
    run()
  }
  const items = buildContextMenuItems({
    locale,
    onOpenInNewWindow,
    onRequestRename,
    onDeletePaths,
    onExportPdf,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
  }, entry, selectAction)

  return createPortal(
    <div
      ref={ctxMenuRef}
      className="fixed z-[12000] rounded-md border bg-popover p-1 shadow-md"
      style={getContextMenuPositionStyle(ctxMenu, { minWidth: 240 })}
      data-testid="document-list-context-menu"
    >
      {items.map((item) => <DocumentListContextMenuButton key={item.label} item={item} />)}
    </div>,
    document.body,
  )
}

export { DocumentRenameDialog as DocumentListRenameDialog } from '../document-chrome/DocumentRenameDialog'
