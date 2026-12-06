import { useEffect, useMemo } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry } from '../types'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { filterEntriesToVisibleWorkspaces, workspaceIdentityFromDocumentRoot } from '../utils/workspaces'

interface DocumentRootScopeOptions {
  roots: readonly DocumentRoot[]
  documentRootPath: string
  loaded: boolean
  windowMode: boolean
}

function selectedDocumentRoot(roots: readonly DocumentRoot[], path: string): DocumentRoot[] {
  if (!path.trim()) return []
  const registered = roots.find(root => root.path === path)
  if (!registered) return [{ path, label: path.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? path }]
  const { label, available, shortLabel, color, icon } = registered
  return [{ path, label, available, shortLabel, color, icon }]
}

function useSelectedRootBridge(paths: string[], loaded: boolean, windowMode: boolean): void {
  useEffect(() => {
    if (windowMode || !loaded) return
    const request = { documentRootPath: paths[0] ?? null, documentRootPaths: paths }
    const operation = isTauri()
      ? invoke<string>('sync_document_root_mcp_bridge', request)
      : mockInvoke<string>('sync_document_root_mcp_bridge', request)
    void operation.catch(error => console.warn('Failed to sync the selected document scope:', error))
  }, [paths, loaded, windowMode])
}

export function useDocumentRootScope({ roots, documentRootPath, loaded, windowMode }: DocumentRootScopeOptions) {
  const selectedRoots = useMemo(() => selectedDocumentRoot(roots, documentRootPath), [roots, documentRootPath])
  const rootPaths = useMemo(() => documentRootPath.trim() ? [documentRootPath] : [], [documentRootPath])
  const inspectorRoots = useMemo(() => windowMode ? [] : selectedRoots.map(root =>
    workspaceIdentityFromDocumentRoot(root)), [selectedRoots, windowMode])
  useSelectedRootBridge(rootPaths, loaded, windowMode)
  return {
    selectedRootPath: documentRootPath,
    indexedRoots: windowMode ? undefined : selectedRoots,
    folderRoots: windowMode ? undefined : selectedRoots,
    visibleRootPaths: windowMode ? undefined : rootPaths,
    writableRootPaths: rootPaths,
    inspectorRoots,
  }
}

export function useVisibleDocumentEntries(entries: FileEntry[], visibleRootPaths: readonly string[] | undefined): FileEntry[] {
  return useMemo(() => filterEntriesToVisibleWorkspaces(entries, visibleRootPaths), [entries, visibleRootPaths])
}
