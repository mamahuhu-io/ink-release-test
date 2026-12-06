import { translate, type AppLocale } from '../../lib/i18n'
import { useCallback, useState } from 'react'
import type { DocumentNavigationSelection, FileEntry } from '../../types'
import {
  folderLabel,
  invokeRenameFolder,
  type FolderTab,
  updateSelectionAfterFolderRename,
  updateTabsAfterFolderRename,
} from './folderActionUtils'

interface UseFolderRenameInput {
  locale?: AppLocale
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  reloadFolders: () => Promise<unknown>
  reloadDocumentRoot: () => Promise<FileEntry[]>
  selection: DocumentNavigationSelection
  setSelection: (selection: DocumentNavigationSelection) => void
  setTabs: React.Dispatch<React.SetStateAction<FolderTab[]>>
  setToastMessage: (message: string | null) => void
  documentRootPath: string
}

export function useFolderRename(options: UseFolderRenameInput) {
  const { locale = 'en', activeTabPathRef, handleSwitchTab, reloadFolders, reloadDocumentRoot, selection, setSelection, setTabs, setToastMessage, documentRootPath } = options
  const [renamingFolderPath, setRenamingFolderPath] = useState<string | null>(null)

  const cancelFolderRename = useCallback(() => setRenamingFolderPath(null), [])
  const startFolderRename = useCallback((folderPath: string) => setRenamingFolderPath(folderPath), [])

  const renameFolder = useCallback(
    async (folderPath: string, nextName: string) => {
    const trimmedName = nextName.trim()
    if (trimmedName === folderLabel({ folderPath })) {
      setRenamingFolderPath(null)
      return true
    }

    try {
        const renameResult = await invokeRenameFolder({
          documentRootPath,
          folderPath,
          newName: trimmedName,
        })
      setRenamingFolderPath(null)
      await reloadFolders()
      const refreshedEntries = await reloadDocumentRoot()
      updateTabsAfterFolderRename({
        activeTabPathRef,
        handleSwitchTab,
        refreshedEntries,
        renameResult,
        setTabs,
        documentRootPath,
      })
      updateSelectionAfterFolderRename({
        refreshedEntries,
        renameResult,
        selection,
        setSelection,
        documentRootPath,
      })
      setToastMessage(translate(locale, 'folder.rename.success', { name: trimmedName }))
      return true
    } catch (error) {
      setToastMessage(translate(locale, 'folder.rename.failed', { error: String(error) }))
      return false
    }
    },
    [
      activeTabPathRef,
      handleSwitchTab,
      reloadFolders,
      reloadDocumentRoot,
      selection,
      setSelection,
      setTabs,
      setToastMessage,
      locale,
      documentRootPath,
    ],
  )

  const renameSelectedFolder = useCallback(() => {
    if (selection.kind !== 'folder' || !selection.path) return
    startFolderRename(selection.path)
  }, [selection, startFolderRename])

  return {
    cancelFolderRename,
    renameFolder,
    renameSelectedFolder,
    renamingFolderPath,
    startFolderRename,
  }
}
