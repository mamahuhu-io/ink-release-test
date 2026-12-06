import { type Dispatch, type SetStateAction, useCallback, useMemo, useState } from 'react'
import type { RetargetOption } from '../components/document-retargeting/RetargetDocumentDialog'
import type { FolderNode, FileEntry } from '../types'
import { folderPathForRetargetEntry, prependDocumentRootFolderDestination } from '../utils/documentRetargetingPaths'
import { type RetargetFolderOption, useDocumentRetargeting } from './useDocumentRetargeting'
import { useSidebarDocumentDropTargets } from './useSidebarDocumentDropTargets'

type DialogState = { kind: 'folder'; filePath: string } | null

interface DocumentRetargetingUiInput {
  activeEntry: FileEntry | null
  activeDocumentBlocked: boolean
  entries: FileEntry[]
  folders: FolderNode[]
  documentRootPath: string
  moveDocumentToFolder: (
    path: string,
    folderPath: string,
    documentRootPath: string,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
  ) => Promise<{ new_path: string } | null>
}


function buildFolderOptions(
  folders: RetargetFolderOption[],
  entry: FileEntry | null,
  documentRootPath: string,
): RetargetOption[] {
  if (!entry) return []

  const currentFolderPath = folderPathForRetargetEntry({ entry, documentRootPath })
  return folders.map((folder) => ({
    id: folder.path,
    label: folder.label,
    detail: folder.path === folder.label ? undefined : folder.path,
    current: folder.path === currentFolderPath,
  }))
}

function resolveDialogEntry(
  dialogState: DialogState,
  entries: FileEntry[],
  activeEntry: FileEntry | null,
): FileEntry | null {
  if (!dialogState) return null
  return (
    entries.find((entry) => entry.path === dialogState.filePath) ??
    (activeEntry?.path === dialogState.filePath ? activeEntry : null)
  )
}


function hasFolderRetargetDestination(
  activeEntry: FileEntry | null,
  activeDocumentBlocked: boolean,
  folders: RetargetFolderOption[],
  canDropDocumentOnFolder: (filePath: string, folderPath: string) => boolean,
): boolean {
  return (
    !!activeEntry && !activeDocumentBlocked && folders.some((folder) => canDropDocumentOnFolder(activeEntry.path, folder.path))
  )
}

function openDialogForActiveEntry(
  setDialogState: Dispatch<SetStateAction<DialogState>>,
  activeEntry: FileEntry | null,
  enabled: boolean,
  kind: 'folder',
) {
  if (!activeEntry || !enabled) return
  setDialogState({ kind, filePath: activeEntry.path })
}

async function selectFromDialogState(
  dialogState: DialogState,
  kind: 'folder',
  value: string,
  runSelection: (filePath: string, value: string) => Promise<'updated' | 'noop' | 'error'>,
): Promise<boolean> {
  if (!dialogState || dialogState.kind !== kind) return false
  const result = await runSelection(dialogState.filePath, value)
  return result !== 'error'
}

function useDocumentRetargetDialogState({
  activeEntry,
  canMoveActiveDocumentToFolder,
  moveIntoFolder,
}: {
  activeEntry: FileEntry | null
  canMoveActiveDocumentToFolder: boolean
  moveIntoFolder: (filePath: string, folderPath: string) => Promise<'updated' | 'noop' | 'error'>
}) {
  const [dialogState, setDialogState] = useState<DialogState>(null)

  const openMoveDocumentToFolderDialog = useCallback(() => {
    openDialogForActiveEntry(setDialogState, activeEntry, canMoveActiveDocumentToFolder, 'folder')
  }, [activeEntry, canMoveActiveDocumentToFolder])

  const closeDialog = useCallback(() => {
    setDialogState(null)
  }, [])

  const selectFolder = useCallback(
    async (folderPath: string) => {
      return selectFromDialogState(dialogState, 'folder', folderPath, moveIntoFolder)
    },
    [dialogState, moveIntoFolder],
  )

  return {
    dialogState,
    openMoveDocumentToFolderDialog,
    closeDialog,
    selectFolder,
  }
}

function buildDialogOptions(
  availableFolders: RetargetFolderOption[],
  dialogEntry: FileEntry | null,
  documentRootPath: string,
) {
  return {
    folderOptions: buildFolderOptions(availableFolders, dialogEntry, documentRootPath),
  }
}

function buildDocumentRetargetingUiState(params: {
  dialogState: DialogState
  dialogEntry: FileEntry | null
  canMoveActiveDocumentToFolder: boolean
  openMoveDocumentToFolderDialog: () => void
  canDropDocumentOnFolder: (filePath: string, folderPath: string) => boolean
  moveIntoFolder: (filePath: string, folderPath: string) => Promise<'updated' | 'noop' | 'error'>
  folderOptions: RetargetOption[]
  closeDialog: () => void
  selectFolder: (folderPath: string) => Promise<boolean>
}) {
  return {
    isDialogOpen: params.dialogState !== null,
    dialogState: params.dialogState,
    dialogEntry: params.dialogEntry,
    canMoveActiveDocumentToFolder: params.canMoveActiveDocumentToFolder,
    openMoveDocumentToFolderDialog: params.openMoveDocumentToFolderDialog,
    canDropDocumentOnFolder: params.canDropDocumentOnFolder,
    moveIntoFolder: params.moveIntoFolder,
    folderOptions: params.folderOptions,
    closeDialog: params.closeDialog,
    selectFolder: params.selectFolder,
  }
}

function useDocumentRetargetingRuntime(options: DocumentRetargetingUiInput) {
  const runtime = useDocumentRetargeting(options)
  useSidebarDocumentDropTargets({
    canDropDocumentOnFolder: runtime.canDropDocumentOnFolder,
    moveDocumentToFolder: runtime.moveIntoFolder,
  })
  return runtime
}

export function useDocumentRetargetingUi(options: DocumentRetargetingUiInput) {
  const { activeEntry, activeDocumentBlocked, entries, documentRootPath } = options
  const { availableFolders, canDropDocumentOnFolder, moveIntoFolder } =
    useDocumentRetargetingRuntime(options)
  const folderDestinations = useMemo<RetargetFolderOption[]>(() => {
    return prependDocumentRootFolderDestination(availableFolders, documentRootPath)
  }, [availableFolders, documentRootPath])
  const canMoveActiveDocumentToFolder = hasFolderRetargetDestination(
    activeEntry,
    activeDocumentBlocked,
    folderDestinations,
    canDropDocumentOnFolder,
  )
  const { dialogState, openMoveDocumentToFolderDialog, closeDialog, selectFolder } =
    useDocumentRetargetDialogState({
      activeEntry,
      canMoveActiveDocumentToFolder,
      moveIntoFolder,
    })
  const dialogEntry = useMemo(
    () => resolveDialogEntry(dialogState, entries, activeEntry),
    [activeEntry, dialogState, entries],
  )
  const { folderOptions } = buildDialogOptions(folderDestinations, dialogEntry, documentRootPath)
  return buildDocumentRetargetingUiState({
    dialogState,
    dialogEntry,
    canMoveActiveDocumentToFolder,
    openMoveDocumentToFolderDialog,
    canDropDocumentOnFolder,
    moveIntoFolder,
    folderOptions,
    closeDialog,
    selectFolder,
  })
}
