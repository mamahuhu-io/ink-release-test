import type { Dispatch, SetStateAction } from 'react'
import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry } from '../types'
import { loadWorkspaceEntries } from './fileIndexCommands'
import {
  nearestLoadedWorkspaceAncestor,
  replaceWorkspaceEntries,
  retagNestedWorkspaceEntries,
} from './documentRootWorkspaceEntries'

interface ProgressiveWorkspaceLoadOptions {
  desiredWorkspacePaths: readonly string[]
  isCurrentDocumentRootPath: (path: string) => boolean
  loadedPaths: Set<string>
  loadingPaths: Set<string>
  setEntries: Dispatch<SetStateAction<FileEntry[]>>
  documentRootPath: string
  documentRoots: DocumentRoot[]
}

function missingWorkspaceDocumentRoots(options: ProgressiveWorkspaceLoadOptions): DocumentRoot[] {
  return options.documentRoots.filter((documentRoot) => (
    options.desiredWorkspacePaths.includes(documentRoot.path)
    && !options.loadedPaths.has(documentRoot.path)
    && !options.loadingPaths.has(documentRoot.path)
  ))
}

function reuseLoadedAncestor(options: ProgressiveWorkspaceLoadOptions, documentRoot: DocumentRoot): boolean {
  const ancestorPath = nearestLoadedWorkspaceAncestor(documentRoot.path, options.loadedPaths)
  if (!ancestorPath) return false

  options.loadedPaths.add(documentRoot.path)
  options.setEntries((entries) => retagNestedWorkspaceEntries({
    ancestorPath,
    entries,
    nestedDocumentRoot: documentRoot,
  }))
  return true
}

async function loadWorkspace(options: ProgressiveWorkspaceLoadOptions, documentRoot: DocumentRoot): Promise<void> {
  try {
    if (reuseLoadedAncestor(options, documentRoot)) return
    const loadedEntries = await loadWorkspaceEntries(documentRoot, {
      forceReload: documentRoot.path === options.documentRootPath,
      reloadIfEmpty: true,
    })
    if (!options.isCurrentDocumentRootPath(options.documentRootPath)) return
    options.loadedPaths.add(documentRoot.path)
    options.setEntries((entries) => replaceWorkspaceEntries({
      entries,
      fallbackDocumentRootPath: options.documentRootPath,
      loadedEntries,
      loadedWorkspacePath: documentRoot.path,
      documentRoots: options.documentRoots,
    }))
  } catch (error) {
    console.warn(`Failed to load workspace entries for ${documentRoot.path}:`, error)
  } finally {
    options.loadingPaths.delete(documentRoot.path)
  }
}

export function startProgressiveWorkspaceLoads(options: ProgressiveWorkspaceLoadOptions): void {
  const missingDocumentRoots = missingWorkspaceDocumentRoots(options)
  if (missingDocumentRoots.length === 0) return
  for (const documentRoot of missingDocumentRoots) options.loadingPaths.add(documentRoot.path)

  window.setTimeout(() => {
    void (async () => {
      for (const documentRoot of missingDocumentRoots) {
        if (!options.isCurrentDocumentRootPath(options.documentRootPath)) break
        await loadWorkspace(options, documentRoot)
      }
    })()
  }, 0)
}
