import type { FileEntry } from '../types'
import { filePreviewKind } from './filePreview'
import { documentDirectory } from './documentDirectory'
import { normalizeFileEntry } from './fileIndexNormalization'
import { workspaceIdentityFromDocumentRoot } from './workspaces'

export function documentSessionEntries(paths: string[], roots: string[], entries: FileEntry[]): FileEntry[] {
  return paths.flatMap(path => {
    const root = documentDirectory(path, roots)
    const existing = entries.find(entry => entry.path === path)
    if (existing) return [existing]
    const filename = path.replaceAll('\\', '/').split('/').pop() ?? path
    const workspace = workspaceIdentityFromDocumentRoot({ path: root, label: root.split('/').pop() ?? root })
    const fileKind = filePreviewKind({ path, filename }) ? 'binary' : undefined
    return [normalizeFileEntry({ path, filename, title: filename, fileKind }, root, 0, workspace)]
  })
}
