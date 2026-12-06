import { useMemo, useState } from 'react'
import type { FolderNode, FileEntry } from '../../types'
import { buildDocumentTree, documentAncestors, relativeDocumentPath, searchDocumentRows, visibleDocumentRows } from './documentTreeModel'

function revealAncestors(expanded: ReadonlySet<string>, path: string | null) {
  return new Set([...expanded, ...(path ? documentAncestors(path) : [])])
}

export function useDocumentTreeState(entries: FileEntry[], folders: FolderNode[], root: string, activeFilePath?: string) {
  const [query, setQuery] = useState('')
  const active = relativeDocumentPath(activeFilePath ?? '', root)
  const [disclosure, setDisclosure] = useState(() => ({ active, expanded: revealAncestors(new Set(['']), active) }))
  const current = disclosure.active === active ? disclosure : { active, expanded: revealAncestors(disclosure.expanded, active) }
  if (current !== disclosure) setDisclosure(current)
  const tree = useMemo(() => buildDocumentTree(entries, folders, root), [entries, folders, root])
  const searching = query.trim().length > 0
  const rows = useMemo(() => searching ? searchDocumentRows(entries, root, query) : visibleDocumentRows(tree, current.expanded),
    [searching, entries, root, query, tree, current.expanded])
  const toggle = (path: string) => setDisclosure(previous => {
    const expanded = new Set(previous.expanded)
    if (expanded.has(path)) expanded.delete(path)
    else expanded.add(path)
    return { ...previous, expanded }
  })
  const expand = (path: string) => setDisclosure(previous => ({
    ...previous, expanded: new Set([...previous.expanded, ...documentAncestors(`${path}/_`), path]),
  }))
  return { rows, searching, query, setQuery, expanded: current.expanded, toggle, expand }
}
