import type { FileEntry } from '../types'
import { findByFilePath, joinDocumentRootPath, normalizeFilePathForIdentity, filePathsMatch } from './filePathIdentity'

interface DocumentChangeRefreshOptions {
  activeTabPath: string | null
  getActiveTabPath?: () => string | null
  removeActiveDocument: () => void
  hasUnsavedChanges: (path: string) => boolean
  isActiveTabContentCurrent?: (path: string) => Promise<boolean> | boolean
  reloadFolders: () => Promise<unknown> | unknown
  reloadFileIndex: () => Promise<FileEntry[]>
  replaceActiveTab: (entry: FileEntry) => Promise<void>
  refocusActiveEditor?: (path: string) => void
  shouldRefocusActiveEditor?: () => boolean
  updatedFiles: string[]
  documentRootPath: string
}

function resolveUpdatedFilePath(options: { path: string; documentRootPath: string }): string {
  const { path, documentRootPath } = options
  const normalizedPath = normalizeFilePathForIdentity(path)
  if (normalizedPath.startsWith('/') || /^[A-Za-z]:\//u.test(normalizedPath)) return normalizedPath
  return normalizeFilePathForIdentity(joinDocumentRootPath(documentRootPath, path))
}

function didPullUpdateActiveDocument(options: {
  updatedFiles: string[]
  documentRootPath: string
  activeTabPath: string
}): boolean {
  const { activeTabPath, updatedFiles, documentRootPath } = options
  return updatedFiles.some((path) => filePathsMatch(resolveUpdatedFilePath({ path, documentRootPath }), activeTabPath))
}

function didActivePathChange(options: { initialPath: string; latestPath: string }): boolean {
  const { initialPath, latestPath } = options
  return !filePathsMatch(initialPath, latestPath)
}

function findExternallyMovedActiveEntry(options: {
  activeTabPath: string
  entries: FileEntry[]
  updatedFiles: string[]
  documentRootPath: string
}): FileEntry | null {
  const { activeTabPath, entries, updatedFiles, documentRootPath } = options
  if (!didPullUpdateActiveDocument(options)) return null
  const activeFilename = normalizeFilePathForIdentity(activeTabPath).split('/').pop()
  const updatedPaths = new Set(updatedFiles.map((path) => resolveUpdatedFilePath({ path, documentRootPath })))
  const candidates = entries.filter((entry) => isExternallyMovedCandidate({
    activeFilename,
    activeTabPath,
    entry,
    updatedPaths,
  }))

  const [candidate] = candidates
  return candidates.length === 1 && candidate ? candidate : null
}

function isExternallyMovedCandidate(options: {
  activeFilename: string | undefined
  activeTabPath: string
  entry: FileEntry
  updatedPaths: Set<string>
}): boolean {
  const { activeFilename, activeTabPath, entry, updatedPaths } = options
  if (filePathsMatch(entry.path, activeTabPath)) return false
  if (entry.filename !== activeFilename) return false
  return updatedPaths.has(normalizeFilePathForIdentity(entry.path))
}

function isActivePathBlocked(options: {
  activeTabPath: string | null
  latestActiveTabPath: string | null
  hasUnsavedChanges: DocumentChangeRefreshOptions['hasUnsavedChanges']
}): boolean {
  const { activeTabPath, latestActiveTabPath, hasUnsavedChanges } = options
  if (!activeTabPath) return true
  if (!latestActiveTabPath) return true
  if (didActivePathChange({ initialPath: activeTabPath, latestPath: latestActiveTabPath })) return true
  return hasUnsavedChanges(latestActiveTabPath)
}

function shouldReplaceActiveEntry(options: {
  activePath: string
  movedEntry: FileEntry | null
  refreshedEntry: FileEntry | null
  updatedFiles: string[]
  documentRootPath: string
}): boolean {
  const {
    activePath,
    movedEntry,
    refreshedEntry,
    updatedFiles,
    documentRootPath,
  } = options
  if (movedEntry) return true
  if (!refreshedEntry) return false
  return didPullUpdateActiveDocument({ updatedFiles, documentRootPath, activeTabPath: activePath })
}

async function shouldKeepCurrentActiveEntryMounted(options: {
  activePath: string
  isActiveTabContentCurrent?: DocumentChangeRefreshOptions['isActiveTabContentCurrent']
  movedEntry: FileEntry | null
  shouldReplace: boolean | null
}): Promise<boolean> {
  const {
    activePath,
    isActiveTabContentCurrent,
    movedEntry,
    shouldReplace,
  } = options
  if (!shouldReplace || movedEntry || !isActiveTabContentCurrent) return false
  return await isActiveTabContentCurrent(activePath) === true
}

async function applyActiveEntryReplacement(options: {
  activePath: string
  removeActiveDocument: DocumentChangeRefreshOptions['removeActiveDocument']
  replaceActiveTab: DocumentChangeRefreshOptions['replaceActiveTab']
  refocusActiveEditor?: DocumentChangeRefreshOptions['refocusActiveEditor']
  replacementEntry: FileEntry | null
  shouldRefocusActiveEditor?: DocumentChangeRefreshOptions['shouldRefocusActiveEditor']
  shouldReplace: boolean | null
}): Promise<boolean> {
  const {
    activePath,
    removeActiveDocument,
    replaceActiveTab,
    refocusActiveEditor,
    replacementEntry,
    shouldRefocusActiveEditor,
    shouldReplace,
  } = options
  if (!replacementEntry || !shouldReplace) return false

  const shouldRefocus = shouldRefocusActiveEditor?.() === true
  if (!filePathsMatch(activePath, replacementEntry.path)) removeActiveDocument()
  await replaceActiveTab(replacementEntry)
  if (shouldRefocus) refocusActiveEditor?.(replacementEntry.path)
  return true
}

function currentActivePath(options: DocumentChangeRefreshOptions): string | null {
  return options.getActiveTabPath ? options.getActiveTabPath() : options.activeTabPath
}

function refreshIsBlocked(options: DocumentChangeRefreshOptions): boolean {
  return isActivePathBlocked({
    activeTabPath: options.activeTabPath,
    latestActiveTabPath: currentActivePath(options),
    hasUnsavedChanges: options.hasUnsavedChanges,
  })
}

function findActiveCandidates(
  options: DocumentChangeRefreshOptions,
  entries: FileEntry[],
  activePath: string,
) {
  const refreshedEntry = findByFilePath(entries, activePath) ?? null
  const movedEntry = refreshedEntry ? null : findExternallyMovedActiveEntry({
    activeTabPath: activePath,
    entries,
    updatedFiles: options.updatedFiles,
    documentRootPath: options.documentRootPath,
  })
  return { refreshedEntry, movedEntry }
}

async function reconcileActiveEntry(
  options: DocumentChangeRefreshOptions,
  entries: FileEntry[],
  activePath: string,
): Promise<void> {
  const { refreshedEntry, movedEntry } = findActiveCandidates(options, entries, activePath)
  const replacementEntry = refreshedEntry ?? movedEntry
  const shouldReplace = shouldReplaceActiveEntry({
    activePath,
    movedEntry,
    refreshedEntry,
    updatedFiles: options.updatedFiles,
    documentRootPath: options.documentRootPath,
  })
  if (await shouldKeepCurrentActiveEntryMounted({
    activePath,
    isActiveTabContentCurrent: options.isActiveTabContentCurrent,
    movedEntry,
    shouldReplace,
  })) return
  if (refreshIsBlocked(options)) return
  const handledReplacement = await applyActiveEntryReplacement({
    activePath,
    removeActiveDocument: options.removeActiveDocument,
    replaceActiveTab: options.replaceActiveTab,
    refocusActiveEditor: options.refocusActiveEditor,
    replacementEntry,
    shouldRefocusActiveEditor: options.shouldRefocusActiveEditor,
    shouldReplace,
  })
  if (handledReplacement || replacementEntry) return
  if (didPullUpdateActiveDocument({
    activeTabPath: activePath,
    updatedFiles: options.updatedFiles,
    documentRootPath: options.documentRootPath,
  })) options.removeActiveDocument()
}

export async function refreshDocumentChanges(options: DocumentChangeRefreshOptions): Promise<FileEntry[]> {
  const [entries] = await Promise.all([
    options.reloadFileIndex(),
    Promise.resolve(options.reloadFolders()),
  ])
  const activePath = currentActivePath(options)
  if (activePath && !refreshIsBlocked(options)) await reconcileActiveEntry(options, entries, activePath)
  return entries
}
