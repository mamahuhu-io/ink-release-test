import { useState } from 'react'
import type { FolderCreationParent } from '../../types'
import { useFolderContextMenu } from './useFolderContextMenu'
import type { DocumentSidebarProps } from './documentTreeTypes'

export function useDocumentFolderActions(options: DocumentSidebarProps, expand: (path: string) => void) {
  const [creationParent, setCreationParent] = useState<FolderCreationParent | null>(null)
  const menu = useFolderContextMenu({
    ...options,
    onCreateFolder: options.onCreateFolder ? (path, rootPath) => setCreationParent({ path, rootPath }) : undefined,
  })
  const create = async (name: string) => {
    if (!creationParent || !name.trim()) return false
    const created = await options.onCreateFolder?.(name.trim(), creationParent)
    if (!created) return false
    expand(creationParent.path)
    setCreationParent(null)
    return true
  }
  const startCreating = () => {
    const selection = options.selection
    setCreationParent(selection.kind === 'folder' ? { path: selection.path, rootPath: selection.rootPath ?? options.documentRootPath }
      : { path: '', rootPath: options.documentRootPath })
  }
  return { menu, creationParent, setCreationParent, create, startCreating }
}
