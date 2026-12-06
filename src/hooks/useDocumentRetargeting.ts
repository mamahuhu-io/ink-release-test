import { useCallback, useMemo } from 'react'
import type { FolderNode, FileEntry } from '../types'
import { trackDocumentRetargeted } from '../lib/productAnalytics'
import {
  flattenRetargetFolders,
  folderPathForRetargetEntry,
  normalizeRetargetFolderPath,
} from '../utils/documentRetargetingPaths'

type RetargetResult = 'updated' | 'noop' | 'error'

export type { RetargetFolderOption } from '../utils/documentRetargetingPaths'

interface DocumentRetargetingInput {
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

function entryByPath(params: { entries: FileEntry[]; filePath: string }): FileEntry | undefined {
  return params.entries.find((entry) => entry.path === params.filePath)
}


function canRetargetEntryToFolder(params: {
    entry: FileEntry | undefined
    folderPath: string
    documentRootPath: string
}): boolean {
  if (!params.entry) return false
  return (
    folderPathForRetargetEntry({
      entry: params.entry,
      documentRootPath: params.documentRootPath,
    }) !== normalizeRetargetFolderPath(params.folderPath)
  )
}


async function moveEntryToFolder(options: {
  entry: FileEntry | undefined
  filePath: string
  folderPath: string
  documentRootPath: string
  moveDocumentToFolder: (
    path: string,
    folderPath: string,
    documentRootPath: string,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
  ) => Promise<{ new_path: string } | null>
}): Promise<RetargetResult> {
  const { entry, filePath, folderPath, documentRootPath, moveDocumentToFolder } = options
  const normalizedFolderPath = normalizeRetargetFolderPath(folderPath)
  if (!entry) return 'error'
  if (folderPathForRetargetEntry({ entry, documentRootPath }) === normalizedFolderPath) return 'noop'

  const result = await moveDocumentToFolder(filePath, normalizedFolderPath, documentRootPath, () => {},
  )
  if (!result) return 'error'
  if (result.new_path === filePath) return 'noop'
  trackDocumentRetargeted({
    targetKind: 'folder',
    folderDestination: normalizedFolderPath ? 'folder' : 'root',
  })
  return 'updated'
}

export function useDocumentRetargeting(options: DocumentRetargetingInput) {
  const { entries, folders, documentRootPath, moveDocumentToFolder } =
    options
  const availableFolders = useMemo(() => flattenRetargetFolders(folders), [folders])

  const canDropDocumentOnFolder = useCallback(
    (filePath: string, folderPath: string) => {
    return canRetargetEntryToFolder({
      entry: entryByPath({ entries, filePath }),
      folderPath,
      documentRootPath,
    })
    },
    [entries, documentRootPath],
  )

  const moveIntoFolder = useCallback(
    async (filePath: string, folderPath: string): Promise<RetargetResult> => {
    return moveEntryToFolder({
      entry: entryByPath({ entries, filePath }),
      filePath,
      folderPath,
      documentRootPath,
      moveDocumentToFolder,
    })
    },
    [entries, moveDocumentToFolder, documentRootPath],
  )

  return {
    availableFolders,
    canDropDocumentOnFolder,
    moveIntoFolder,
  }
}
