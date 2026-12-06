import type { FileEntry } from '../types'
import { refreshDocumentChanges } from './documentChangeRefresh'

interface DocumentWindowRefreshOptions {
  activeTabPath: string | null
  applyEntry: (entry: FileEntry) => void
  removeActiveDocument: () => void
  currentEntries: FileEntry[]
  getActiveTabPath?: () => string | null
  hasUnsavedChanges: (path: string) => boolean
  isActiveTabContentCurrent?: (path: string) => Promise<boolean> | boolean
  paths: string[]
  refreshFullIndex: (paths: string[]) => Promise<FileEntry[]>
  reloadEntry: (path: string) => Promise<FileEntry | null>
  replaceActiveTab: (entry: FileEntry) => Promise<void>
  refocusActiveEditor?: (path: string) => void
  shouldRefocusActiveEditor?: () => boolean
  documentRootPath: string
}

function mergeReloadedEntries(currentEntries: FileEntry[], reloadedEntries: FileEntry[]): FileEntry[] {
  const reloadedByPath = new Map(reloadedEntries.map((entry) => [entry.path, entry]))
  const merged = currentEntries.map((entry) => reloadedByPath.get(entry.path) ?? entry)
  const currentPaths = new Set(currentEntries.map((entry) => entry.path))
  return [...merged, ...reloadedEntries.filter((entry) => !currentPaths.has(entry.path))]
}

export async function refreshDocumentWindowChanges(
  options: DocumentWindowRefreshOptions,
): Promise<FileEntry[]> {
  if (options.paths.length === 0) return options.refreshFullIndex(options.paths)

  let reloadedEntries: Array<FileEntry | null>
  try {
    reloadedEntries = await Promise.all(options.paths.map((path) => options.reloadEntry(path)))
  } catch {
    return options.refreshFullIndex(options.paths)
  }
  if (reloadedEntries.some((entry) => !entry)) return options.refreshFullIndex(options.paths)

  const presentEntries = reloadedEntries.filter((entry): entry is FileEntry => entry !== null)
  for (const entry of presentEntries) options.applyEntry(entry)
  const nextEntries = mergeReloadedEntries(options.currentEntries, presentEntries)
  return refreshDocumentChanges({
    activeTabPath: options.activeTabPath,
    removeActiveDocument: options.removeActiveDocument,
    getActiveTabPath: options.getActiveTabPath,
    hasUnsavedChanges: options.hasUnsavedChanges,
    isActiveTabContentCurrent: options.isActiveTabContentCurrent,
    reloadFolders: () => undefined,
    reloadFileIndex: () => Promise.resolve(nextEntries),
    replaceActiveTab: options.replaceActiveTab,
    refocusActiveEditor: options.refocusActiveEditor,
    shouldRefocusActiveEditor: options.shouldRefocusActiveEditor,
    updatedFiles: options.paths,
    documentRootPath: options.documentRootPath,
  })
}
