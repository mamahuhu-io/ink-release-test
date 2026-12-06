import { DotsThree, FileText } from '@phosphor-icons/react'
import { Button } from '../ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu'
import { translate } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import { clearDraggedDocumentPath, writeDocumentDragData } from '../../utils/documentDragDrop'
import { normalizedDocumentPath, type DocumentTreeRow } from './documentTreeModel'
import type { DocumentSidebarProps } from './documentTreeTypes'

export function DocumentFileRow({ row, options, searching, onRename }: {
  row: Extract<DocumentTreeRow, { kind: 'file' }>
  options: DocumentSidebarProps
  searching: boolean
  onRename: () => void
}) {
  const { entry } = row
  const { locale = 'en' } = options
  const active = normalizedDocumentPath(options.activeFilePath ?? '') === normalizedDocumentPath(entry.path)
  const open = () => {
    trackEvent('document_navigation_opened', { source: searching ? 'sidebar_search' : 'sidebar_tree', depth: row.path.split('/').length - 1 })
    options.onSelectDocument?.(entry)
  }
  return <div className={`flex min-w-0 items-center rounded ${active ? 'bg-[var(--accent-blue-light)] text-primary' : ''}`}
    draggable onDragStart={event => writeDocumentDragData(event.dataTransfer, entry.path)} onDragEnd={clearDraggedDocumentPath}>
    <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 py-1.5 text-xs" title={entry.path}
      data-tree-focus aria-current={active ? 'page' : undefined} aria-label={entry.filename} onClick={open}>
      <FileText size={17} className="shrink-0" />
      <span className="min-w-0 text-left"><span className="block truncate">{entry.filename}</span>
        {searching && <span className="block truncate text-[11px] text-muted-foreground">{row.path}</span>}
      </span>
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={entry.path}><DotsThree size={16} /></Button></DropdownMenuTrigger>
      <DropdownMenuContent>
        {options.onRenameFile && <DropdownMenuItem onSelect={onRename}>{translate(locale, "documentList.context.renameDocument")}</DropdownMenuItem>}
        {options.onRevealFile && <DropdownMenuItem onSelect={() => options.onRevealFile?.(entry.path)}>{translate(locale, 'editor.toolbar.revealFile')}</DropdownMenuItem>}
        {options.onCopyFilePath && <DropdownMenuItem onSelect={() => options.onCopyFilePath?.(entry.path)}>{translate(locale, 'editor.toolbar.copyFilePath')}</DropdownMenuItem>}
        {options.onDeleteFile && <DropdownMenuItem onSelect={() => options.onDeleteFile?.(entry.path)}>{translate(locale, 'document.delete')}</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
}
