import { useCallback, useState } from 'react'
import { translate, type AppLocale } from '../../lib/i18n'
import type { DocumentNavigationSelection, FileEntry } from '../../types'
import {
  clearDeletedFolderTabs,
  type ConfirmFolderDeleteState,
  type FolderTab,
  folderLabel,
  invokeDeleteFolder,
  resetSelectionIfFolderDeleted,
} from './folderActionUtils'

interface UseFolderDeleteInput {
  locale?: AppLocale
  onFolderDeleted?: (folderPath: string) => void
  activeTabPathRef: React.MutableRefObject<string | null>
  clearFolderRename: () => void
  closeAllTabs: () => void
  reloadFolders: () => Promise<unknown>
  reloadDocumentRoot: () => Promise<FileEntry[]>
  selection: DocumentNavigationSelection
  setSelection: (selection: DocumentNavigationSelection) => void
  setTabs: React.Dispatch<React.SetStateAction<FolderTab[]>>
  setToastMessage: (message: string | null) => void
  documentRootPath: string
}

export function useFolderDelete(options: UseFolderDeleteInput) {
  const { locale = 'en', onFolderDeleted, activeTabPathRef, clearFolderRename, closeAllTabs, reloadFolders, reloadDocumentRoot, selection, setSelection, setTabs, setToastMessage, documentRootPath } = options
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<ConfirmFolderDeleteState | null>(null)

  const requestDeleteFolder = useCallback(
    (folderPath: string) => {
    clearFolderRename()
    setConfirmDeleteFolder({
      path: folderPath,
      title: translate(locale, 'folder.delete.title', { name: folderLabel({ folderPath }) }),
        message:
          translate(locale, 'folder.delete.description'),
      confirmLabel: translate(locale, 'sidebar.action.deleteFolder'),
    })
    },
    [clearFolderRename, locale],
  )

  const cancelDeleteFolder = useCallback(() => setConfirmDeleteFolder(null), [])

  const confirmDeleteSelectedFolder = useCallback(async () => {
    if (!confirmDeleteFolder) return

    const folderPath = confirmDeleteFolder.path
    try {
      setConfirmDeleteFolder(null)
      await invokeDeleteFolder({ documentRootPath, folderPath })
      if (onFolderDeleted) onFolderDeleted(folderPath)
      else clearDeletedFolderTabs({
        activeTabPathRef,
        closeAllTabs,
        folderPath,
        setTabs,
        documentRootPath,
      })
      await reloadFolders()
      const refreshedEntries = await reloadDocumentRoot()
      resetSelectionIfFolderDeleted({
        folderPath,
        refreshedEntries,
        selection,
        setSelection,
        documentRootPath,
      })
      setToastMessage(translate(locale, 'folder.delete.success', { name: folderLabel({ folderPath }) }))
    } catch (error) {
      setToastMessage(translate(locale, 'folder.delete.failed', { error: String(error) }))
    }
  }, [
    onFolderDeleted,
    locale,
    activeTabPathRef,
    closeAllTabs,
    confirmDeleteFolder,
    reloadFolders,
    reloadDocumentRoot,
    selection,
    setSelection,
    setTabs,
    setToastMessage,
    documentRootPath,
  ])

  const deleteSelectedFolder = useCallback(() => {
    if (selection.kind !== 'folder' || !selection.path) return
    requestDeleteFolder(selection.path)
  }, [requestDeleteFolder, selection])

  return {
    cancelDeleteFolder,
    confirmDeleteFolder,
    confirmDeleteSelectedFolder,
    deleteSelectedFolder,
    requestDeleteFolder,
  }
}
