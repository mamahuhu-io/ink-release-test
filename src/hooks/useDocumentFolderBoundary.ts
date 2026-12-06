import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { useFolderRegistry } from './useFolderRegistry'

type FolderActions = Pick<ReturnType<typeof useFolderRegistry>,
  'selectFolder' | 'registerFolder' | 'openFolder' | 'createFolder' | 'removeFolder'>

interface SaveBoundary {
  saveDocuments: () => Promise<void>
  reportError: (error: unknown, phase: 'save' | 'folder') => void
}

function useFolderAction<Args extends unknown[]>(action: (...args: Args) => unknown, boundaryRef: RefObject<SaveBoundary>, queueRef: RefObject<Promise<void>>, propagate = false) {
  return useCallback((...args: Args): Promise<void> => {
    const operation = queueRef.current.then(async () => {
      let phase: 'save' | 'folder' = 'save'
      try {
        await boundaryRef.current.saveDocuments()
        phase = 'folder'
        await action(...args)
      } catch (error) {
        boundaryRef.current.reportError(error, phase)
        if (propagate) throw error
      }
    })
    queueRef.current = operation.catch(() => {})
    return operation
  }, [action, boundaryRef, queueRef, propagate])
}

/** All renderer folder changes cross the same save boundary before mutating selection. */
export function useDocumentFolderBoundary<T extends FolderActions>(
  actions: T,
  saveDocuments: () => Promise<void>,
  reportError: (error: unknown, phase: 'save' | 'folder') => void,
) {
  const boundaryRef = useRef({ saveDocuments, reportError })
  const queueRef = useRef(Promise.resolve())
  useEffect(() => { boundaryRef.current = { saveDocuments, reportError } })
  return {
    ...actions,
    selectFolder: useFolderAction(actions.selectFolder, boundaryRef, queueRef),
    registerFolder: useFolderAction(actions.registerFolder, boundaryRef, queueRef, true),
    openFolder: useFolderAction(actions.openFolder, boundaryRef, queueRef),
    createFolder: useFolderAction(actions.createFolder, boundaryRef, queueRef),
    removeFolder: useFolderAction(actions.removeFolder, boundaryRef, queueRef),
  }
}
