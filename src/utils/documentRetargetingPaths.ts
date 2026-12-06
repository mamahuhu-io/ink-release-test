import type { FolderNode, FileEntry } from '../types'

export interface RetargetFolderOption {
  path: string
  label: string
}

function normalizePathSeparators(path: string): string {
  return path.trim().replace(/\\/g, '/')
}

export function normalizeRetargetFolderPath(folderPath: string): string {
  return normalizePathSeparators(folderPath).replace(/^\/+|\/+$/g, '')
}

function normalizeBasePath(path: string): string {
  return normalizePathSeparators(path).replace(/\/+$/g, '')
}

function folderPathForRelativePath(relativePath: string): string {
  const normalizedPath = normalizePathSeparators(relativePath).replace(/^\/+/g, '')
  const lastSlashIndex = normalizedPath.lastIndexOf('/')
  return lastSlashIndex >= 0 ? normalizedPath.slice(0, lastSlashIndex) : ''
}

export function folderPathForRetargetEntry({
  entry,
  documentRootPath,
}: {
  entry: FileEntry
  documentRootPath: string
}): string {
  const normalizedDocumentRootPath = normalizeBasePath(documentRootPath)
  const normalizedEntryPath = normalizePathSeparators(entry.path)
  const documentRootPrefix = `${normalizedDocumentRootPath}/`
  const relativePath = normalizedDocumentRootPath && normalizedEntryPath.startsWith(documentRootPrefix)
    ? normalizedEntryPath.slice(documentRootPrefix.length)
    : entry.filename
  return folderPathForRelativePath(relativePath)
}

export function flattenRetargetFolders(nodes: FolderNode[]): RetargetFolderOption[] {
  return nodes.flatMap((node) => [
    { path: normalizeRetargetFolderPath(node.path), label: node.name },
    ...flattenRetargetFolders(node.children),
  ])
}

export function documentRootRetargetFolder(documentRootPath: string): RetargetFolderOption | null {
  const normalizedDocumentRootPath = normalizeBasePath(documentRootPath)
  const rootLabel = normalizedDocumentRootPath.split('/').filter(Boolean).pop()
  return rootLabel ? { path: '', label: rootLabel } : null
}

export function prependDocumentRootFolderDestination(
  folders: RetargetFolderOption[],
  documentRootPath: string,
): RetargetFolderOption[] {
  const rootFolder = documentRootRetargetFolder(documentRootPath)
  return rootFolder ? [rootFolder, ...folders] : folders
}
