import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'

/** Exact file permissions are independent of recent folders and directory roots. */
export function useDocumentFileAccess(initialPath?: string) {
  const [files, setFiles] = useState<readonly string[]>([])
  const authorizeFile = useCallback((path: string): Promise<string> => {
    const operation = isTauri()
      ? invoke<string>('authorize_document_file', { path })
      : mockInvoke<string>('authorize_document_file', { path })
    return operation.then(canonical => {
      if (!isTauri()) return canonical
      return invoke('sync_document_asset_scope', { path: canonical }).then(() => canonical)
    }).then(canonical => {
      if (typeof canonical !== 'string' || !canonical) throw new Error('DOCUMENT_PATH_UNAVAILABLE')
      setFiles(current => current.includes(canonical) ? current : [...current, canonical])
      return canonical
    })
  }, [])
  useEffect(() => {
    if (!initialPath) return
    void authorizeFile(initialPath).catch(error => console.warn('Document window access failed:', error))
  }, [authorizeFile, initialPath])
  const retargetFile = useCallback((oldPath: string, newPath: string) => {
    setFiles(current => current.map(path => path === oldPath ? newPath : path))
  }, [])
  return { files, authorizeFile, retargetFile }
}
