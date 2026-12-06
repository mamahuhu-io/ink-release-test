import type { ReactNode } from 'react'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '../ui/context-menu'
import type { FileEntry } from '../../types'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import { translate, type AppLocale } from '../../lib/i18n'

export interface DocumentTabFileActions {
  onRenameFilename?: (path: string, stem: string) => void | Promise<unknown>
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
}

export function DocumentTabMenu({ entry, locale, children, onClose, onRequestRename, onRevealFile, onCopyFilePath }: Omit<DocumentTabFileActions, 'onRenameFilename'> & {
  entry: FileEntry
  locale: AppLocale
  children: ReactNode
  onClose: () => void
  onRequestRename?: () => void
}) {
  return <ContextMenu>
    <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
    <ContextMenuContent>
      {isMarkdownEntry(entry) && onRequestRename && <ContextMenuItem onSelect={onRequestRename}>{translate(locale, 'editor.filename.rename')}</ContextMenuItem>}
      {onRevealFile && <ContextMenuItem onSelect={() => onRevealFile(entry.path)}>{translate(locale, 'editor.toolbar.revealFile')}</ContextMenuItem>}
      {onCopyFilePath && <ContextMenuItem onSelect={() => onCopyFilePath(entry.path)}>{translate(locale, 'editor.toolbar.copyFilePath')}</ContextMenuItem>}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={onClose}>{translate(locale, 'document.closeTab')}</ContextMenuItem>
    </ContextMenuContent>
  </ContextMenu>
}
