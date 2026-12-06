import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri/index'
import type { DetectedRename } from '../components/RenameDetectedBanner'

interface UseDocumentRenameDetectionArgs {
  documentRootPath: string
  reloadFileIndex: () => unknown
  setToastMessage: (message: string) => void
}

interface UseDocumentRenameDetectionResult {
  detectedRenames: DetectedRename[]
  handleUpdateWikilinks: () => Promise<void>
  handleDismissRenames: () => void
}

export function useDocumentRenameDetection({
  documentRootPath,
  reloadFileIndex,
  setToastMessage,
}: UseDocumentRenameDetectionArgs): UseDocumentRenameDetectionResult {
  const [detectedRenames, setDetectedRenames] = useState<DetectedRename[]>([])

  useEffect(() => {
    if (!isTauri() || !documentRootPath) return

    const handleFocus = () => {
      invoke<DetectedRename[]>('detect_renames', { args: { documentRootPath } })
        .then((renames) => {
          if (renames.length > 0) setDetectedRenames(renames)
        })
        .catch((err) => console.warn('[documents] Git rename detection failed:', err))
    }

    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [documentRootPath])

  const handleUpdateWikilinks = useCallback(async () => {
    if (!isTauri()) return

    try {
      const count = await invoke<number>('update_wikilinks_for_renames', {
        args: { documentRootPath, renames: detectedRenames },
      })
      setDetectedRenames([])
      reloadFileIndex()
      setToastMessage(`Updated wikilinks in ${count} file${count !== 1 ? 's' : ''}`)
    } catch (err) {
      setToastMessage(`Failed to update wikilinks: ${err}`)
    }
  }, [detectedRenames, reloadFileIndex, setToastMessage, documentRootPath])

  const handleDismissRenames = useCallback(() => setDetectedRenames([]), [])

  return {
    detectedRenames,
    handleUpdateWikilinks,
    handleDismissRenames,
  }
}
