import { normalizedDocumentPath, parentDocumentPath, relativeDocumentPath } from './documentTreePaths'
export { normalizedDocumentPath, parentDocumentPath, relativeDocumentPath, documentAncestors } from './documentTreePaths'
import type { FolderNode, FileEntry } from '../../types'

export interface DocumentDirectory {
  node: FolderNode
  folders: DocumentDirectory[]
  files: FileEntry[]
}
export type DocumentTreeRow =
  | { kind: 'folder'; key: string; path: string; depth: number; directory: DocumentDirectory }
  | { kind: 'file'; key: string; path: string; depth: number; entry: FileEntry }

function createDirectory(path: string, rootPath: string): DocumentDirectory {
  return { node: { path, name: path.split('/').pop() || normalizedDocumentPath(rootPath).split('/').pop() || rootPath, rootPath, children: [] }, folders: [], files: [] }
}

function ensureDirectory(directories: Map<string, DocumentDirectory>, path: string, root: string): DocumentDirectory {
  const existing = directories.get(path)
  if (existing) return existing
  const directory = createDirectory(path, root)
  directories.set(path, directory)
  if (path) ensureDirectory(directories, parentDocumentPath(path), root).folders.push(directory)
  return directory
}

function addFolders(directories: Map<string, DocumentDirectory>, folders: FolderNode[], root: string) {
  for (const folder of folders) {
    if (folder.rootPath && normalizedDocumentPath(folder.rootPath) !== normalizedDocumentPath(root)) continue
    ensureDirectory(directories, normalizedDocumentPath(folder.path), root).node.name = folder.name
    addFolders(directories, folder.children, root)
  }
}

export function buildDocumentTree(entries: FileEntry[], folders: FolderNode[], rootPath: string): DocumentDirectory {
  const directories = new Map<string, DocumentDirectory>()
  const root = ensureDirectory(directories, '', rootPath)
  addFolders(directories, folders, rootPath)
  for (const entry of entries) {
    const path = relativeDocumentPath(entry.path, rootPath)
    if (!path) continue
    ensureDirectory(directories, parentDocumentPath(path), rootPath).files.push(entry)
  }
  for (const directory of directories.values()) {
    directory.folders.sort((a, b) => a.node.name.localeCompare(b.node.name))
    directory.files.sort((a, b) => a.filename.localeCompare(b.filename))
  }
  return root
}

export function visibleDocumentRows(root: DocumentDirectory, expanded: ReadonlySet<string>): DocumentTreeRow[] {
  const rows: DocumentTreeRow[] = []
  function visit(directory: DocumentDirectory, depth: number) {
    const path = directory.node.path
    rows.push({ kind: 'folder', key: `folder:${path}`, path, depth, directory })
    if (!expanded.has(path)) return
    directory.folders.forEach(child => visit(child, depth + 1))
    for (const entry of directory.files) {
      const filePath = path ? `${path}/${entry.filename}` : entry.filename
      rows.push({ kind: 'file', key: `file:${entry.path}`, path: filePath, depth: depth + 1, entry })
    }
  }
  visit(root, 0)
  return rows
}

export function searchDocumentRows(entries: FileEntry[], root: string, query: string): DocumentTreeRow[] {
  const needle = query.trim().toLocaleLowerCase()
  return entries.flatMap((entry): DocumentTreeRow[] => {
    const path = relativeDocumentPath(entry.path, root)
    if (!path || !entry.filename.toLocaleLowerCase().includes(needle)) return []
    return [{ kind: 'file', key: `file:${entry.path}`, path, depth: 0, entry }]
  }).sort((a, b) => a.path.localeCompare(b.path))
}
