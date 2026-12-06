import { CaretDown, CaretRight, Folder, FolderOpen } from '@phosphor-icons/react'
import { useRef, type MouseEvent } from 'react'
import { Button } from '../ui/button'
import { FolderNameInput } from './FolderNameInput'
import { translate } from '../../lib/i18n'
import { readDraggedDocumentPath } from '../../utils/documentDragDrop'
import type { FolderNode } from '../../types'
import type { DocumentSidebarProps } from './documentTreeTypes'

export function DocumentFolderRow({ node, expanded, options, toggle, openMenu }: {
  node: FolderNode
  expanded: boolean
  options: DocumentSidebarProps
  toggle: () => void
  openMenu: (node: FolderNode, event: MouseEvent<HTMLElement>) => void
}) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { locale = 'en', selection } = options
  const selected = selection.kind === 'folder' && selection.path === node.path
  const select = () => options.onSelect({ kind: 'folder', path: node.path, rootPath: node.rootPath })
  const canDrop = (dataTransfer: DataTransfer) => {
    const path = readDraggedDocumentPath(dataTransfer)
    return path && options.onCanDropDocumentOnFolder?.(path, node.path) ? path : null
  }
  if (node.path && options.renamingFolderPath === node.path && options.onRenameFolder) {
    return <FolderNameInput ariaLabel={translate(locale, 'sidebar.folder.name')} placeholder={translate(locale, 'sidebar.folder.name')}
      initialValue={node.name} testId="rename-folder-input" selectTextOnFocus submitOnBlur
      onCancel={() => options.onCancelRenameFolder?.()} onSubmit={name => options.onRenameFolder!(node.path, name)} />
  }
  return <div className={`flex items-center rounded ${selected ? 'bg-accent' : ''}`}>
    <Button variant="ghost" size="icon" className="size-6 shrink-0" tabIndex={-1} aria-expanded={expanded}
      aria-label={translate(locale, expanded ? 'sidebar.folder.collapse' : 'sidebar.folder.expand', { name: node.name })}
      onClick={() => { buttonRef.current?.focus(); toggle() }}>{expanded ? <CaretDown size={12} /> : <CaretRight size={12} />}</Button>
    <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 px-1 py-1.5 text-xs"
      ref={buttonRef} data-tree-focus data-testid={`folder-row:${node.path}`} data-document-drop-folder={node.path}
      title={node.path || node.name} onClick={event => { event.currentTarget.focus(); select() }} onDoubleClick={toggle}
      onContextMenu={event => { select(); openMenu(node, event) }}
      onDragOver={event => { if (canDrop(event.dataTransfer)) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } }}
      onDrop={event => {
        const path = canDrop(event.dataTransfer)
        if (!path) return
        event.preventDefault()
        void options.onMoveDocumentToFolder?.(path, node.path)
      }}>
      {expanded ? <FolderOpen size={17} weight="fill" className="shrink-0" /> : <Folder size={17} className="shrink-0" />}
      <span className="truncate">{node.name}</span>
    </Button>
  </div>
}
