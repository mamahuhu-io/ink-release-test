import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry, WorkspaceIdentity } from '../types'
import { uniqueNonBlankWorkspacePaths, workspacePathOrEmpty } from '../utils/workspacePaths'
import { workspaceIdentityFromDocumentRoot } from '../utils/workspaces'

export function uniqueWorkspacePathsFromDocumentRoots(documentRootPath: string, documentRoots?: DocumentRoot[]): string[] {
  const paths = documentRoots?.length
    ? documentRoots.map((documentRoot) => documentRoot.path)
    : [documentRootPath]
  return uniqueNonBlankWorkspacePaths(paths)
}

export function workspacePathSetKey(paths: readonly string[]): string {
  return paths.join('\n')
}

function entryWorkspacePath(entry: FileEntry, fallbackDocumentRootPath: string): string {
  return workspacePathOrEmpty(entry.workspace?.path) || workspacePathOrEmpty(fallbackDocumentRootPath)
}

function normalizedBoundaryPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

function isPathInside(path: string, root: string): boolean {
  const normalizedPath = normalizedBoundaryPath(path)
  const normalizedRoot = normalizedBoundaryPath(root)
  return normalizedPath === normalizedRoot || normalizedPath.startsWith(`${normalizedRoot}/`)
}

export function nearestLoadedWorkspaceAncestor(path: string, loadedPaths: Set<string>): string | null {
  return [...loadedPaths]
    .filter((candidate) => candidate !== path && isPathInside(path, candidate))
    .sort((left, right) => right.length - left.length)[0] ?? null
}

export function retagNestedWorkspaceEntries({
  entries,
  nestedDocumentRoot,
  ancestorPath,
}: {
  entries: FileEntry[]
  nestedDocumentRoot: DocumentRoot
  ancestorPath: string
}): FileEntry[] {
  const identity = workspaceIdentityFromDocumentRoot(nestedDocumentRoot)
  return entries.map((entry) => (
    entryWorkspacePath(entry, ancestorPath) === ancestorPath && isPathInside(entry.path, nestedDocumentRoot.path)
      ? { ...entry, workspace: identity }
      : entry
  ))
}

function preferMostSpecificWorkspace(entries: FileEntry[]): FileEntry[] {
  const preferred = new Map<string, FileEntry>()
  for (const entry of entries) {
    const current = preferred.get(entry.path)
    const currentSpecificity = current ? workspaceSpecificity(current) : -1
    const nextSpecificity = workspaceSpecificity(entry)
    if (!current || nextSpecificity > currentSpecificity) preferred.set(entry.path, entry)
  }
  return [...preferred.values()]
}

function workspaceSpecificity(entry: FileEntry): number {
  const workspacePath = entry.workspace?.path ?? ''
  return isPathInside(entry.path, workspacePath) ? workspacePath.length : -1
}

export function initialDocumentRootsForPath(path: string, documentRoots?: DocumentRoot[]): DocumentRoot[] | undefined {
  if (!documentRoots?.length) return undefined
  const matchingDocumentRoots = documentRoots.filter((documentRoot) => documentRoot.path === path)
  return matchingDocumentRoots.length > 0 ? matchingDocumentRoots : undefined
}

function workspacePathsFromEntries(
  entries: FileEntry[],
  fallbackDocumentRootPath: string,
  inferFallbackWorkspacePath: boolean,
): string[] {
  const paths = new Set<string>()
  for (const entry of entries) {
    const path = inferFallbackWorkspacePath
      ? entryWorkspacePath(entry, fallbackDocumentRootPath)
      : workspacePathOrEmpty(entry.workspace?.path)
    if (path) paths.add(path)
  }
  return [...paths]
}

export function loadedWorkspacePathsFromEntries(
  entries: FileEntry[],
  fallbackDocumentRootPath: string,
  options: { inferFallbackWorkspacePath?: boolean } = {},
): string[] {
  const inferFallbackWorkspacePath = options.inferFallbackWorkspacePath ?? true
  const paths = workspacePathsFromEntries(entries, fallbackDocumentRootPath, inferFallbackWorkspacePath)
  if (paths.length > 0) return paths
  const fallbackPath = workspacePathOrEmpty(fallbackDocumentRootPath)
  return inferFallbackWorkspacePath && fallbackPath ? [fallbackPath] : []
}

function workspaceIdentityMetadataMatches(
  current: WorkspaceIdentity | undefined,
  identity: WorkspaceIdentity,
): boolean {
  if (!current) return false
  return ![
    current.label !== identity.label,
    current.alias !== identity.alias,
    current.shortLabel !== identity.shortLabel,
    current.color !== identity.color,
    current.icon !== identity.icon,
    current.available !== identity.available,
  ].includes(true)
}

export function retagEntriesForWorkspaceMetadata({
  entries,
  fallbackDocumentRootPath,
  documentRoots,
}: {
  entries: FileEntry[]
  fallbackDocumentRootPath: string
  documentRoots?: DocumentRoot[]
}): FileEntry[] {
  if (!documentRoots?.length) return entries

  const identitiesByPath = new Map(documentRoots.flatMap((documentRoot) => {
    const path = workspacePathOrEmpty(documentRoot.path)
    return path
      ? [[path, workspaceIdentityFromDocumentRoot(documentRoot)] as const]
      : []
  }))
  let nextEntries: FileEntry[] | null = null

  entries.forEach((entry, index) => {
    const identity = identitiesByPath.get(entryWorkspacePath(entry, fallbackDocumentRootPath))
    const nextEntry = identity && !workspaceIdentityMetadataMatches(entry.workspace, identity)
      ? { ...entry, workspace: identity }
      : entry
    if (nextEntry === entry && nextEntries === null) return

    nextEntries ??= entries.slice(0, index)
    nextEntries.push(nextEntry)
  })

  return nextEntries ?? entries
}

export function pruneEntriesOutsideWorkspaceSet({
  desiredPaths,
  entries,
  fallbackDocumentRootPath,
}: {
  desiredPaths: readonly string[]
  entries: FileEntry[]
  fallbackDocumentRootPath: string
}): FileEntry[] {
  const desiredPathSet = new Set(uniqueNonBlankWorkspacePaths(desiredPaths))
  const nextEntries = entries.filter((entry) => desiredPathSet.has(entryWorkspacePath(entry, fallbackDocumentRootPath)))
  return nextEntries.length === entries.length ? entries : nextEntries
}

export function replaceWorkspaceEntries({
  entries,
  fallbackDocumentRootPath,
  loadedEntries,
  loadedWorkspacePath,
  documentRoots,
}: {
  entries: FileEntry[]
  fallbackDocumentRootPath: string
  loadedEntries: FileEntry[]
  loadedWorkspacePath: string
  documentRoots?: DocumentRoot[]
}): FileEntry[] {
  return retagEntriesForWorkspaceMetadata({
    entries: preferMostSpecificWorkspace([
      ...entries.filter((entry) => entryWorkspacePath(entry, fallbackDocumentRootPath) !== loadedWorkspacePath),
      ...loadedEntries,
    ]),
    fallbackDocumentRootPath,
    documentRoots,
  })
}

export function replaceLoadedWorkspaceEntries({
  entries,
  fallbackDocumentRootPath,
  loadedEntries,
  documentRoots,
}: {
  entries: FileEntry[]
  fallbackDocumentRootPath: string
  loadedEntries: FileEntry[]
  documentRoots?: DocumentRoot[]
}): FileEntry[] {
  const loadedPathSet = new Set(loadedWorkspacePathsFromEntries(loadedEntries, fallbackDocumentRootPath))
  return retagEntriesForWorkspaceMetadata({
    entries: preferMostSpecificWorkspace([
      ...entries.filter((entry) => !loadedPathSet.has(entryWorkspacePath(entry, fallbackDocumentRootPath))),
      ...loadedEntries,
    ]),
    fallbackDocumentRootPath,
    documentRoots,
  })
}
