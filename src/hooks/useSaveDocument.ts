import { useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke, updateMockContent } from '../mock-tauri/index'
import { cacheDocumentContent } from './useTabManagement'
import { acknowledgeDocumentDraft } from '../utils/documentDrafts'

export async function persistContent(path: string, content: string): Promise<void> {
  if (isTauri()) {
    await invoke('save_document_source', { path, content })
  } else {
    await mockInvoke('save_document_source', { path, content })
  }
  try { acknowledgeDocumentDraft(path, content) }
  catch (error) { console.warn('Could not clear saved recovery draft:', error) }
}

/**
 * Hook that provides an explicit save function for note content.
 * Called on Cmd+S — no debounce, no auto-save.
 *
 * @param updateContent - callback to also update in-memory state after save
 */
export function useSaveDocument(updateContent: (path: string, content: string) => void) {
  const saveDocument = useCallback(async (path: string, content: string) => {
    await persistContent(path, content)
    cacheDocumentContent(path, content)
    if (!isTauri()) {
      updateMockContent(path, content)
    }
    updateContent(path, content)
  }, [updateContent])

  return { saveDocument }
}
