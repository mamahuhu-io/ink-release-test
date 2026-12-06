import type { FileEntry, FolderCreationParent, FolderNode, DocumentNavigationSelection } from '../../types'
import type { AppLocale } from '../../lib/i18n'
import type { FolderFileActions } from '../../hooks/useFileActions'

export interface DocumentSidebarProps {
  entries: FileEntry[]
  folders?: FolderNode[]
  selection: DocumentNavigationSelection
  onSelect: (selection: DocumentNavigationSelection) => void
  onSelectDocument?: (entry: FileEntry) => void
  onCreateDocument?: () => void
  onCreateFolder?: (name: string, parent?: FolderCreationParent) => Promise<boolean> | boolean
  onRenameFolder?: (folderPath: string, nextName: string) => Promise<boolean> | boolean
  onDeleteFolder?: (folderPath: string) => void
  folderFileActions?: FolderFileActions
  renamingFolderPath?: string | null
  onStartRenameFolder?: (folderPath: string) => void
  onCancelRenameFolder?: () => void
  onCanDropDocumentOnFolder?: (filePath: string, folderPath: string) => boolean
  onMoveDocumentToFolder?: (filePath: string, folderPath: string) => Promise<unknown> | unknown
  documentRootPath?: string
  activeFilePath?: string
  onRenameFile?: (path: string, name: string) => void
  onDeleteFile?: (path: string) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  workspaceOrder?: readonly string[]
  locale?: AppLocale
  loading?: boolean
  onCollapse?: () => void
  onGoBack?: () => void
  onGoForward?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
}
