import { useState } from 'react'
import { Plus, FolderPlus, ClockCounterClockwise, GitDiff } from '@phosphor-icons/react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { translate } from '../lib/i18n'
import { DocumentListRenameDialog } from './document-list/DocumentListContextMenuView'
import type { FileEntry } from '../types'
import { useDragRegion } from '../hooks/useDragRegion'
import type { DocumentSidebarProps } from './document-tree/documentTreeTypes'
import { useDocumentTreeState } from './document-tree/useDocumentTreeState'
import { DocumentFolderActions } from './document-tree/DocumentFolderActions'
import { useDocumentFolderActions } from './document-tree/useDocumentFolderActions'
import { DocumentTreeList } from './document-tree/DocumentTreeList'

export function DocumentSidebar(options: DocumentSidebarProps) {
  return <DocumentBrowser key={options.documentRootPath} options={options} />
}

const NO_FOLDERS: NonNullable<DocumentSidebarProps['folders']> = []

function DocumentBrowser({ options }: { options: DocumentSidebarProps }) {
  const { dragRegionRef } = useDragRegion<HTMLDivElement>()
  const { entries, folders = NO_FOLDERS, onSelect, onCreateDocument, documentRootPath = '', locale = 'en' } = options
  const [renaming, setRenaming] = useState<FileEntry | null>(null)
  const tree = useDocumentTreeState(entries, folders, documentRootPath, options.activeFilePath)
  const actions = useDocumentFolderActions(options, tree.expand)
  return <aside className="flex h-full min-h-0 flex-col border-r border-border bg-sidebar p-2">
    <div ref={dragRegionRef} className="flex h-10 shrink-0 items-center gap-1 pt-1" style={{ paddingLeft: 'var(--ink-macos-traffic-light-padding, 0px)' }}>
      <Button variant="ghost" className="min-w-0 flex-1 justify-start truncate text-xs" title={documentRootPath}
        onClick={() => { onSelect({ kind: 'filter', filter: 'all' }); tree.expand(''); tree.setQuery('') }}>{documentRootPath.split(/[\\/]/).filter(Boolean).pop()}</Button>
      {options.onCreateFolder && <Button variant="ghost" size="icon" aria-label={translate(locale, 'document.createFolder')}
        onClick={actions.startCreating}><FolderPlus size={16} /></Button>}
      <Button variant="ghost" size="icon" aria-label={translate(locale, 'document.new')} onClick={() => onCreateDocument?.()}><Plus size={16} /></Button>
    </div>
    <Input className="my-2 h-8 shrink-0" value={tree.query} onChange={event => tree.setQuery(event.target.value)} aria-label={translate(locale, 'document.searchFiles')} placeholder={translate(locale, 'document.searchFiles')} />
    {options.loading && entries.length === 0 ? (
      <div className="min-h-0 flex-1 px-2 py-3" aria-busy="true">
        <p role="status" className="startup-loading-hint m-0 text-xs text-muted-foreground">{translate(locale, 'pulse.loading')}</p>
      </div>
    ) : <DocumentTreeList options={options} tree={tree} actions={actions} onRename={setRenaming} />}
    <div className="flex shrink-0 border-t border-border pt-2">
      <Button variant="ghost" className="flex-1 text-xs" onClick={() => onSelect({ kind: 'filter', filter: 'changes' })}><GitDiff size={15} />{translate(locale, 'status.changes.label')}</Button>
      <Button variant="ghost" className="flex-1 text-xs" onClick={() => onSelect({ kind: 'filter', filter: 'pulse' })}><ClockCounterClockwise size={15} />{translate(locale, 'status.history.label')}</Button>
    </div>
    <DocumentFolderActions actions={actions} options={options} />
    <DocumentListRenameDialog entry={renaming} locale={locale} onClose={() => setRenaming(null)} onRename={name => {
      if (renaming) options.onRenameFile?.(renaming.path, name)
      setRenaming(null)
    }} />
  </aside>
}
