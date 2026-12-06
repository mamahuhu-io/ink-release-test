import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../../mock-tauri/index'
import type { DocumentNavigationSelection, FileEntry } from '../../types'

export interface FolderRenameResult {
  old_path: string
  new_path: string
}

export interface FolderTab {
  entry: FileEntry
  content: string
}

export interface ConfirmFolderDeleteState {
  path: string
  title: string
  message: string
  confirmLabel: string
}

export const DEFAULT_SELECTION: DocumentNavigationSelection = { kind: 'filter', filter: 'all' }

function trimTrailingSlash(path: string): string {
  return path.endsWith('/') ? path.slice(0, -1) : path
}

export function folderAbsolutePath(params: { documentRootPath: string; folderPath: string }): string {
  const normalizedDocumentRootPath = trimTrailingSlash(params.documentRootPath)
  const normalizedFolderPath = params.folderPath.replace(/^\/+/, '')
  return normalizedFolderPath ? `${normalizedDocumentRootPath}/${normalizedFolderPath}` : normalizedDocumentRootPath
}

export function isWithinPrefix(params: { path: string; prefix: string }): boolean {
  return params.path === params.prefix || params.path.startsWith(`${params.prefix}/`)
}

export function replaceFolderPrefix(params: {
  path: string
  oldPrefix: string
  newPrefix: string
}): string {
  if (!isWithinPrefix({ path: params.path, prefix: params.oldPrefix })) return params.path
  return `${params.newPrefix}${params.path.slice(params.oldPrefix.length)}`
}

export function replaceRelativeFolderPrefix(params: {
  path: string
  oldPrefix: string
  newPrefix: string
}): string {
  if (!isWithinPrefix({ path: params.path, prefix: params.oldPrefix })) return params.path
  return `${params.newPrefix}${params.path.slice(params.oldPrefix.length)}`
}

export function folderLabel(params: { folderPath: string }): string {
  return params.folderPath.split('/').filter(Boolean).at(-1) ?? params.folderPath
}

export async function invokeRenameFolder(params: {
  documentRootPath: string
  folderPath: string
  newName: string
}): Promise<FolderRenameResult> {
  const request = { documentRootPath: params.documentRootPath, folderPath: params.folderPath, newName: params.newName }
  if (isTauri()) {
    return invoke<FolderRenameResult>('rename_folder', request)
  }
  return mockInvoke<FolderRenameResult>('rename_folder', request)
}

export async function invokeDeleteFolder(params: { documentRootPath: string; folderPath: string }): Promise<string> {
  const request = { documentRootPath: params.documentRootPath, folderPath: params.folderPath }
  if (isTauri()) {
    return invoke<string>('delete_folder', request)
  }
  return mockInvoke<string>('delete_folder', request)
}

export function updateSelectionAfterFolderRename(params: {
  refreshedEntries: FileEntry[]
  renameResult: FolderRenameResult
  selection: DocumentNavigationSelection
  setSelection: (selection: DocumentNavigationSelection) => void
  documentRootPath: string
}) {
  const {
    renameResult,
    selection,
    setSelection,
  } = params

  if (selection.kind === 'folder') {
    if (!isWithinPrefix({ path: selection.path, prefix: renameResult.old_path })) return
    setSelection({
      kind: 'folder',
      path: replaceRelativeFolderPrefix({
        path: selection.path,
        oldPrefix: renameResult.old_path,
        newPrefix: renameResult.new_path,
      }),
    })
    return
  }

}

export function updateTabsAfterFolderRename(params: {
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  refreshedEntries: FileEntry[]
  renameResult: FolderRenameResult
  setTabs: React.Dispatch<React.SetStateAction<FolderTab[]>>
  documentRootPath: string
}) {
  const {
    activeTabPathRef,
    handleSwitchTab,
    refreshedEntries,
    renameResult,
    setTabs,
    documentRootPath,
  } = params
  const oldPrefix = folderAbsolutePath({ documentRootPath, folderPath: renameResult.old_path })
  const newPrefix = folderAbsolutePath({ documentRootPath, folderPath: renameResult.new_path })

  setTabs((currentTabs) => currentTabs.map((tab) => {
    if (!isWithinPrefix({ path: tab.entry.path, prefix: oldPrefix })) return tab
    const nextPath = replaceFolderPrefix({ path: tab.entry.path, oldPrefix, newPrefix })
    const refreshedEntry = refreshedEntries.find((entry) => entry.path === nextPath)
    return refreshedEntry ? { ...tab, entry: refreshedEntry } : { ...tab, entry: { ...tab.entry, path: nextPath } }
  }))

  const activeTabPath = activeTabPathRef.current
  if (!activeTabPath || !isWithinPrefix({ path: activeTabPath, prefix: oldPrefix })) return
  handleSwitchTab(replaceFolderPrefix({ path: activeTabPath, oldPrefix, newPrefix }))
}

export function clearDeletedFolderTabs(params: {
  activeTabPathRef: React.MutableRefObject<string | null>
  closeAllTabs: () => void
  folderPath: string
  setTabs: React.Dispatch<React.SetStateAction<FolderTab[]>>
  documentRootPath: string
}) {
  const {
    activeTabPathRef,
    closeAllTabs,
    folderPath,
    setTabs,
    documentRootPath,
  } = params
  const folderPrefix = folderAbsolutePath({ documentRootPath, folderPath })
  const hasActiveTabInFolder = !!activeTabPathRef.current
    && isWithinPrefix({ path: activeTabPathRef.current, prefix: folderPrefix })

  if (hasActiveTabInFolder) {
    closeAllTabs()
    return
  }

  setTabs((currentTabs) => currentTabs.filter((tab) => !isWithinPrefix({ path: tab.entry.path, prefix: folderPrefix })))
}

export function resetSelectionIfFolderDeleted(params: {
  folderPath: string
  refreshedEntries: FileEntry[]
  selection: DocumentNavigationSelection
  setSelection: (selection: DocumentNavigationSelection) => void
  documentRootPath: string
}) {
  const {
    folderPath,
    selection,
    setSelection,
  } = params

  if (selection.kind === 'folder' && isWithinPrefix({ path: selection.path, prefix: folderPath })) {
    setSelection(DEFAULT_SELECTION)
    return
  }

}
