import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso'
import { translate } from '../../lib/i18n'
import type { FileEntry } from '../../types'
import { DocumentFileRow } from './DocumentFileRow'
import { DocumentFolderRow } from './DocumentFolderRow'
import { normalizedDocumentPath, parentDocumentPath, type DocumentTreeRow } from './documentTreeModel'
import type { DocumentSidebarProps } from './documentTreeTypes'
import type { useDocumentFolderActions } from './useDocumentFolderActions'
import type { useDocumentTreeState } from './useDocumentTreeState'

interface TreeListProps {
  options: DocumentSidebarProps
  tree: ReturnType<typeof useDocumentTreeState>
  actions: ReturnType<typeof useDocumentFolderActions>
  onRename: (entry: FileEntry) => void
}

function keyboardDestination(event: KeyboardEvent, row: DocumentTreeRow, index: number, tree: TreeListProps['tree']): number | null {
  const { rows, expanded, toggle } = tree
  switch (event.key) {
    case 'ArrowDown': return Math.min(index + 1, rows.length - 1)
    case 'ArrowUp': return Math.max(0, index - 1)
    case 'Home': return 0
    case 'End': return rows.length - 1
    case 'ArrowRight':
      if (row.kind !== 'folder') return null
      if (!expanded.has(row.path)) { toggle(row.path); return index }
      return rows[index + 1]?.depth > row.depth ? index + 1 : index
    case 'ArrowLeft':
      if (row.kind === 'folder' && expanded.has(row.path)) { toggle(row.path); return index }
      return rows.findIndex(candidate => candidate.kind === 'folder' && candidate.path === parentDocumentPath(row.path))
    default: return null
  }
}

function useTreeNavigation(tree: TreeListProps['tree'], activeFilePath?: string) {
  const virtuoso = useRef<VirtuosoHandle>(null)
  const elements = useRef(new Map<string, HTMLDivElement>())
  const revealed = useRef('')
  const pendingFocus = useRef<string | null>(null)
  const revealKey = `${activeFilePath ?? ''}:${tree.searching}`
  useEffect(() => {
    if (!activeFilePath || revealed.current === revealKey) return
    const index = tree.rows.findIndex(row => row.kind === 'file' && normalizedDocumentPath(row.entry.path) === normalizedDocumentPath(activeFilePath))
    if (index < 0) return
    virtuoso.current?.scrollIntoView({ index, align: 'center' })
    revealed.current = revealKey
  }, [activeFilePath, revealKey, tree.rows])
  const focusRow = (index: number) => {
    const row = tree.rows[index]
    if (!row) return
    pendingFocus.current = row.key
    const focus = () => {
      const button = elements.current.get(row.key)?.querySelector<HTMLButtonElement>('[data-tree-focus]')
      if (button) { button.focus({ preventScroll: true }); pendingFocus.current = null }
    }
    virtuoso.current?.scrollIntoView({ index, done: focus })
    focus()
  }
  const attachRow = (row: DocumentTreeRow, element: HTMLDivElement | null) => {
    if (!element) { elements.current.delete(row.key); return }
    elements.current.set(row.key, element)
    if (pendingFocus.current === row.key) {
      element.querySelector<HTMLButtonElement>('[data-tree-focus]')?.focus({ preventScroll: true })
      pendingFocus.current = null
    }
  }
  const keyDown = (event: KeyboardEvent, row: DocumentTreeRow, index: number) => {
    if (!(event.target instanceof HTMLElement) || !event.target.hasAttribute('data-tree-focus')) return
    const next = keyboardDestination(event, row, index, tree)
    if (next === null) return
    event.preventDefault()
    focusRow(next)
  }
  return { virtuoso, attachRow, keyDown }
}

function treeItemAttributes(row: DocumentTreeRow, options: DocumentSidebarProps, tree: TreeListProps['tree']) {
  const selected = row.kind === 'file' ? row.entry.path === options.activeFilePath
    : options.selection.kind === 'folder' && options.selection.path === row.path
  return {
    role: tree.searching ? undefined : 'treeitem',
    'aria-level': tree.searching ? undefined : row.depth + 1,
    'aria-expanded': row.kind === 'folder' ? tree.expanded.has(row.path) : undefined,
    'aria-selected': selected,
  }
}

export function DocumentTreeList({ options, tree, actions, onRename }: TreeListProps) {
  const { virtuoso, attachRow, keyDown } = useTreeNavigation(tree, options.activeFilePath)
  const { locale = 'en' } = options
  return <div className="min-h-0 flex-1" role={tree.searching ? undefined : 'tree'} aria-label={translate(locale, 'sidebar.group.folders')}>
    <Virtuoso ref={virtuoso} className="h-full" data={tree.rows} increaseViewportBy={400}
      computeItemKey={(_, row) => row.key}
      itemContent={(index, row) => <div ref={element => attachRow(row, element)}
        {...treeItemAttributes(row, options, tree)}
        data-tree-path={row.path} style={{ paddingLeft: row.depth * 16 + (row.kind === 'file' && !tree.searching ? 24 : 0) }}
        onKeyDown={event => keyDown(event, row, index)}>
        {row.kind === 'folder'
          ? <DocumentFolderRow node={row.directory.node} expanded={tree.expanded.has(row.path)} options={options}
            toggle={() => tree.toggle(row.path)} openMenu={actions.menu.handleOpenMenu} />
          : <DocumentFileRow row={row} options={options} searching={tree.searching} onRename={() => onRename(row.entry)} />}
      </div>} />
  </div>
}
