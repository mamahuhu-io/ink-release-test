import { useCallback, useState } from 'react'
import { clearPrefetchCache } from './useTabManagement'
import { resetFileIndexState, type FileIndexResetOptions } from './fileIndexReset'

interface UnavailableDocumentRootStateOptions extends FileIndexResetOptions {
  isCurrentDocumentRootPath: (path: string) => boolean
  documentRootPath: string
}

export function useUnavailableDocumentRootState(options: UnavailableDocumentRootStateOptions) {
  const [unavailableDocumentRootPath, setUnavailableDocumentRootPath] = useState<string | null>(null)
  const {
    clearNewPaths,
    clearUnsaved,
    isCurrentDocumentRootPath,
    setEntries,
    setFolders,
    setIsLoading,
    setModifiedFiles,
    setModifiedFilesError,
    setViews,
    documentRootPath,
  } = options

  const markDocumentRootUnavailable = useCallback((path: string) => {
    if (!isCurrentDocumentRootPath(path)) return
    clearPrefetchCache()
    resetFileIndexState({
      clearNewPaths,
      clearUnsaved,
      setEntries,
      setFolders,
      setIsLoading,
      setModifiedFiles,
      setModifiedFilesError,
      setViews,
    })
    setUnavailableDocumentRootPath(path)
  }, [
    clearNewPaths,
    clearUnsaved,
    isCurrentDocumentRootPath,
    setEntries,
    setFolders,
    setIsLoading,
    setModifiedFiles,
    setModifiedFilesError,
    setViews,
  ])

  const markDocumentRootAvailable = useCallback((path: string) => {
    if (isCurrentDocumentRootPath(path)) setUnavailableDocumentRootPath(null)
  }, [isCurrentDocumentRootPath])

  return {
    markDocumentRootAvailable,
    markDocumentRootUnavailable,
    unavailableDocumentRootPath: unavailableDocumentRootPath === documentRootPath ? unavailableDocumentRootPath : null,
  }
}
