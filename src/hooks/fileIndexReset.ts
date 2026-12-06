import type { FolderNode, ModifiedFile, FileEntry, ViewFile } from '../types'

export interface FileIndexResetOptions {
  clearNewPaths: () => void
  clearUnsaved: () => void
  setEntries: (entries: FileEntry[]) => void
  setFolders: (folders: FolderNode[]) => void
  setIsLoading: (isLoading: boolean) => void
  setModifiedFiles: (files: ModifiedFile[]) => void
  setModifiedFilesError: (message: string | null) => void
  setViews: (views: ViewFile[]) => void
}

export function resetFileIndexState(options: FileIndexResetOptions) {
  options.setEntries([])
  options.setFolders([])
  options.setViews([])
  options.setModifiedFiles([])
  options.setModifiedFilesError(null)
  options.setIsLoading(false)
  options.clearNewPaths()
  options.clearUnsaved()
}
