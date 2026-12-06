import { useEffect } from 'react'
import type { ImmediateCreateOptions } from './useDocumentCreation'

export const CREATE_DOCUMENT_IN_FOLDER_EVENT = "ink:create-document-in-folder"

interface CreateDocumentInFolderDetail {
  folderPath: string
  rootPath?: string
}

type ImmediateCreate = (options?: ImmediateCreateOptions) => void

export function requestCreateDocumentInFolder(folderPath: string, rootPath?: string): void {
  window.dispatchEvent(new CustomEvent<CreateDocumentInFolderDetail>(CREATE_DOCUMENT_IN_FOLDER_EVENT, {
    detail: { folderPath, rootPath },
  }))
}

export function useCreateDocumentInFolderRequests(createDocument: ImmediateCreate): void {
  useEffect(() => {
    const handleCreateDocumentInFolder = (event: Event) => {
      const { folderPath, rootPath } = (event as CustomEvent<CreateDocumentInFolderDetail>).detail
      createDocument({
        creationPath: 'folder_context_menu',
        folderPath,
        documentRootPath: rootPath,
      })
    }

    window.addEventListener(CREATE_DOCUMENT_IN_FOLDER_EVENT, handleCreateDocumentInFolder)
    return () => window.removeEventListener(CREATE_DOCUMENT_IN_FOLDER_EVENT, handleCreateDocumentInFolder)
  }, [createDocument])
}
