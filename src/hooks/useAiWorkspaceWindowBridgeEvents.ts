import { useEffect } from 'react'
import { isTauri } from '../mock-tauri/index'
import { cleanupTauriEventListeners, type TauriUnlisten } from '../utils/tauriEventCleanup'
import {
  AI_WORKSPACE_FILE_CREATED_EVENT,
  AI_WORKSPACE_FILE_MODIFIED_EVENT,
  AI_WORKSPACE_OPEN_DOCUMENT_REQUESTED_EVENT,
  AI_WORKSPACE_DOCUMENT_FILES_CHANGED_EVENT,
} from '../utils/aiPromptBridge'

interface AiWorkspaceWindowBridgeEvents {
  onFileCreated: (path: string) => void
  onFileModified: (path: string) => void
  onOpenDocument: (path: string) => void
  onDocumentFilesChanged: () => void
}

export function useAiWorkspaceWindowBridgeEvents({
  onFileCreated,
  onFileModified,
  onOpenDocument,
  onDocumentFilesChanged,
}: AiWorkspaceWindowBridgeEvents) {
  useEffect(() => {
    if (!isTauri()) return

    let disposed = false
    let unlisteners: TauriUnlisten[] = []

    void import('@tauri-apps/api/event')
      .then(({ listen }) => Promise.all([
        listen<string>(AI_WORKSPACE_OPEN_DOCUMENT_REQUESTED_EVENT, (event) => {
          if (typeof event.payload === 'string') onOpenDocument(event.payload)
        }),
        listen<string>(AI_WORKSPACE_FILE_CREATED_EVENT, (event) => {
          if (typeof event.payload === 'string') onFileCreated(event.payload)
        }),
        listen<string>(AI_WORKSPACE_FILE_MODIFIED_EVENT, (event) => {
          if (typeof event.payload === 'string') onFileModified(event.payload)
        }),
        listen(AI_WORKSPACE_DOCUMENT_FILES_CHANGED_EVENT, () => {
          onDocumentFilesChanged()
        }),
      ]))
      .then((nextUnlisteners) => {
        if (disposed) {
          cleanupTauriEventListeners(nextUnlisteners)
          return
        }
        unlisteners = nextUnlisteners
      })
      .catch(() => undefined)

    return () => {
      disposed = true
      cleanupTauriEventListeners(unlisteners)
    }
  }, [
    onFileCreated,
    onFileModified,
    onOpenDocument,
    onDocumentFilesChanged,
  ])
}
