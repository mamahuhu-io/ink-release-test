import type { AppLocale } from '../lib/i18n'
import type { FolderNode, DocumentNavigationSelection, FileEntry } from '../types'
import type { FolderTab } from './folder-actions/folderActionUtils'
import { useFolderDelete } from './folder-actions/useFolderDelete'
import { useFolderRename } from './folder-actions/useFolderRename'

interface UseFolderActionsInput {
  locale?: AppLocale
  onFolderDeleted?: (folderPath: string) => void
  documentRootPath: string
  selection: DocumentNavigationSelection
  setSelection: (selection: DocumentNavigationSelection) => void
  setTabs: React.Dispatch<React.SetStateAction<FolderTab[]>>
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  closeAllTabs: () => void
  reloadDocumentRoot: () => Promise<FileEntry[]>
  reloadFolders: () => Promise<FolderNode[]>
  setToastMessage: (message: string | null) => void
}

export function useFolderActions(options: UseFolderActionsInput) {
  const {
    documentRootPath,
    selection,
    setSelection,
    setTabs,
    activeTabPathRef,
    handleSwitchTab,
    closeAllTabs,
    reloadDocumentRoot,
    reloadFolders,
    setToastMessage,
  } = options
  const renameActions = useFolderRename({
    locale: options.locale,
    activeTabPathRef,
    handleSwitchTab,
    reloadFolders,
    reloadDocumentRoot,
    selection,
    setSelection,
    setTabs,
    setToastMessage,
    documentRootPath,
  })
  const deleteActions = useFolderDelete({
    locale: options.locale,
    onFolderDeleted: options.onFolderDeleted,
    activeTabPathRef,
    clearFolderRename: renameActions.cancelFolderRename,
    closeAllTabs,
    reloadFolders,
    reloadDocumentRoot,
    selection,
    setSelection,
    setTabs,
    setToastMessage,
    documentRootPath,
  })

  return {
    ...renameActions,
    ...deleteActions,
  }
}
