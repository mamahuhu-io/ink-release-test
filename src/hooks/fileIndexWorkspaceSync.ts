import { useCallback, useEffect, useMemo, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { FileEntry } from '../types'
import type { DocumentRoot } from '../models/documentRoots'

import { hasDocumentRootPath } from './fileIndexCommands'

import { loadedWorkspacePathsFromEntries, pruneEntriesOutsideWorkspaceSet, retagEntriesForWorkspaceMetadata, uniqueWorkspacePathsFromDocumentRoots, workspacePathSetKey } from './documentRootWorkspaceEntries'
import { startProgressiveWorkspaceLoads } from './workspaceProgressiveLoader'

interface WorkspaceLoadRefs {
  initialLoadedDocumentRootPathRef: MutableRefObject<string | null>
  loadedWorkspacePathsRef: MutableRefObject<Set<string>>
  loadingWorkspacePathsRef: MutableRefObject<Set<string>>
}

function useDesiredWorkspacePaths(documentRootPath: string, documentRoots?: DocumentRoot[]) {
  const desiredWorkspacePaths = useMemo(
    () => uniqueWorkspacePathsFromDocumentRoots(documentRootPath, documentRoots),
    [documentRootPath, documentRoots],
  )
  const desiredWorkspaceKey = useMemo(
    () => workspacePathSetKey(desiredWorkspacePaths),
    [desiredWorkspacePaths],
  )
  return { desiredWorkspaceKey, desiredWorkspacePaths }
}

function useWorkspaceLoadRefs() {
  const loadedWorkspacePathsRef = useRef<Set<string>>(new Set())
  const loadingWorkspacePathsRef = useRef<Set<string>>(new Set())
  const initialLoadedDocumentRootPathRef = useRef<string | null>(null)
  const isWorkspacePathLoaded = useCallback((path: string) => (
    path.trim().length > 0 && loadedWorkspacePathsRef.current.has(path)
  ), [])

  return {
    initialLoadedDocumentRootPathRef,
    isWorkspacePathLoaded,
    loadedWorkspacePathsRef,
    loadingWorkspacePathsRef,
  }
}

function keepDesiredWorkspacePaths(
  paths: Set<string>,
  desiredWorkspacePaths: readonly string[],
): Set<string> {
  const desiredPathSet = new Set(desiredWorkspacePaths)
  return new Set([...paths].filter((path) => desiredPathSet.has(path)))
}

function usePrunedWorkspaceLoadRefs(
  {
    loadedWorkspacePathsRef,
    loadingWorkspacePathsRef,
  }: Pick<WorkspaceLoadRefs, 'loadedWorkspacePathsRef' | 'loadingWorkspacePathsRef'>,
  desiredWorkspaceKey: string,
  desiredWorkspacePaths: readonly string[],
) {
  useEffect(() => {
    void desiredWorkspaceKey
    loadedWorkspacePathsRef.current = keepDesiredWorkspacePaths(
      loadedWorkspacePathsRef.current,
      desiredWorkspacePaths,
    )
    loadingWorkspacePathsRef.current = keepDesiredWorkspacePaths(
      loadingWorkspacePathsRef.current,
      desiredWorkspacePaths,
    )
  }, [desiredWorkspaceKey, desiredWorkspacePaths, loadedWorkspacePathsRef, loadingWorkspacePathsRef])
}

function useInitialLoadedWorkspaceMarker({
  entries,
  initialLoadedDocumentRootPathRef,
  isLoading,
  loadedWorkspacePathsRef,
  documentRootPath,
  documentRoots,
}: {
  entries: FileEntry[]
  initialLoadedDocumentRootPathRef: MutableRefObject<string | null>
  isLoading: boolean
  loadedWorkspacePathsRef: MutableRefObject<Set<string>>
  documentRootPath: string
  documentRoots?: DocumentRoot[]
}) {
  useEffect(() => {
    if (isLoading || !hasDocumentRootPath({ documentRootPath }) || initialLoadedDocumentRootPathRef.current === documentRootPath) return
    const inferFallbackWorkspacePath = !documentRoots?.length
    const loadedPaths = inferFallbackWorkspacePath && entries.length === 0
      ? []
      : loadedWorkspacePathsFromEntries(entries, documentRootPath, { inferFallbackWorkspacePath })
    initialLoadedDocumentRootPathRef.current = documentRootPath
    loadedWorkspacePathsRef.current = keepDesiredWorkspacePaths(
      new Set([...loadedWorkspacePathsRef.current, ...loadedPaths]),
      uniqueWorkspacePathsFromDocumentRoots(documentRootPath, documentRoots),
    )
  }, [entries, initialLoadedDocumentRootPathRef, isLoading, loadedWorkspacePathsRef, documentRootPath, documentRoots])
}

function useWorkspaceMetadataRetagEffect({
  desiredWorkspaceKey,
  desiredWorkspacePaths,
  setEntries,
  documentRootPath,
  documentRoots,
}: {
  desiredWorkspaceKey: string
  desiredWorkspacePaths: readonly string[]
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  documentRootPath: string
  documentRoots?: DocumentRoot[]
}) {
  useEffect(() => {
    void desiredWorkspaceKey
    if (!hasDocumentRootPath({ documentRootPath })) return

    setEntries((currentEntries) => retagEntriesForWorkspaceMetadata({
      entries: pruneEntriesOutsideWorkspaceSet({
        desiredPaths: desiredWorkspacePaths,
        entries: currentEntries,
        fallbackDocumentRootPath: documentRootPath,
      }),
      fallbackDocumentRootPath: documentRootPath,
      documentRoots,
    }))
  }, [ desiredWorkspaceKey, desiredWorkspacePaths, setEntries, documentRootPath, documentRoots])
}

function useMissingWorkspaceLoads(options: {
  desiredWorkspaceKey: string
  desiredWorkspacePaths: readonly string[]
  isCurrentDocumentRootPath: (path: string) => boolean
  isLoading: boolean
  loadedWorkspacePathsRef: MutableRefObject<Set<string>>
  loadingWorkspacePathsRef: MutableRefObject<Set<string>>
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  documentRootPath: string
  documentRoots?: DocumentRoot[]
}) {
  const {
    desiredWorkspaceKey,
    desiredWorkspacePaths,
    isCurrentDocumentRootPath,
    isLoading,
    loadedWorkspacePathsRef,
    loadingWorkspacePathsRef,
    setEntries,
    documentRootPath,
    documentRoots,
} = options
  useEffect(() => {
    void desiredWorkspaceKey
    if (!hasDocumentRootPath({ documentRootPath }) || !documentRoots?.length || isLoading) return

    startProgressiveWorkspaceLoads({
      desiredWorkspacePaths,
      isCurrentDocumentRootPath,
      loadedPaths: loadedWorkspacePathsRef.current,
      loadingPaths: loadingWorkspacePathsRef.current,
      setEntries,
      documentRootPath,
      documentRoots,
    })
  }, [
    desiredWorkspaceKey,
    desiredWorkspacePaths,
    isCurrentDocumentRootPath,
    isLoading,
    loadedWorkspacePathsRef,
    loadingWorkspacePathsRef,
    setEntries,
    documentRootPath,
    documentRoots
  ])
}

export function useWorkspaceEntrySync({
  entries,
  isCurrentDocumentRootPath,
  isLoading,
  setEntries,
  documentRootPath,
  documentRoots,
}: {
  entries: FileEntry[]
  isCurrentDocumentRootPath: (path: string) => boolean
  isLoading: boolean
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  documentRootPath: string
  documentRoots?: DocumentRoot[]
}) {
  const { desiredWorkspaceKey, desiredWorkspacePaths } = useDesiredWorkspacePaths(documentRootPath, documentRoots)
  const refs = useWorkspaceLoadRefs()

  usePrunedWorkspaceLoadRefs(refs, desiredWorkspaceKey, desiredWorkspacePaths)
  useInitialLoadedWorkspaceMarker({ entries, documentRootPath, documentRoots, isLoading, ...refs })
  useWorkspaceMetadataRetagEffect({
    desiredWorkspaceKey,
    desiredWorkspacePaths,
    setEntries,
    documentRootPath,
    documentRoots,
  })
  useMissingWorkspaceLoads({
    desiredWorkspaceKey,
    desiredWorkspacePaths,
    isCurrentDocumentRootPath,
    isLoading,
    setEntries,
    documentRootPath,
    documentRoots,
    ...refs,
  })

  return refs.isWorkspacePathLoaded
}
