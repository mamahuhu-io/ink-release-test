import { FolderContextMenu } from './FolderContextMenu'
import type { useDocumentFolderActions } from './useDocumentFolderActions'
import { DocumentCreateFolderDialog } from './DocumentCreateFolderDialog'
import type { DocumentSidebarProps } from './documentTreeTypes'

export function DocumentFolderActions({ actions, options }: {
  actions: ReturnType<typeof useDocumentFolderActions>
  options: DocumentSidebarProps
}) {
  const { locale = 'en' } = options
  const { menu, creationParent, setCreationParent, create } = actions
  return <>
    <FolderContextMenu menu={menu.contextMenu} menuRef={menu.menuRef}
      onCreateDocument={menu.handleCreateDocumentFromMenu} onCreateFolder={options.onCreateFolder ? menu.handleCreateFolderFromMenu : undefined}
      onRename={menu.handleRenameFromMenu} onDelete={menu.handleDeleteFromMenu}
      onReveal={menu.handleRevealFromMenu} onCopyPath={menu.handleCopyPathFromMenu} locale={locale} />
    {creationParent && <DocumentCreateFolderDialog locale={locale} onClose={() => setCreationParent(null)} onCreate={create} />}
  </>
}
