import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry } from '../types'
import { normalizeDocumentRelativePath } from './filePathIdentity'
import { slugifyDocumentStem } from './documentSlug'
import { relativePathStem, wikilinkDisplay, wikilinkTarget } from './wikilink'
import { linkNamespaceSlug } from './workspaces'

export interface WikilinkCreationDestination {
  relativePath: string
  documentRootPath: string
}

export interface WikilinkCreationRequest {
  destination: WikilinkCreationDestination
  title: string
}

interface ResolveWikilinkCreationRequestOptions {
  fallbackDocumentRootPath: string
  sourceEntry?: FileEntry
  target: string
  documentRoots?: readonly DocumentRoot[]
}

interface ParsedCreationTarget {
  hasPathQualifier: boolean
  segments: string[]
}

interface ResolvedCreationTarget {
  destinationDocumentRootPath: string
  folderPath: string
  targetTitle: string
}

function normalizedTargetSegments(target: string): string[] {
  const segments: string[] = []
  for (const segment of target.replace(/\\/gu, '/').split('/')) {
    const trimmed = segment.trim()
    if (!trimmed || trimmed === '.') continue
    if (trimmed === '..') {
      segments.pop()
      continue
    }
    segments.push(trimmed)
  }
  return segments
}

function matchingDocumentRoot(
  firstSegment: string | undefined,
  documentRoots: readonly DocumentRoot[],
): DocumentRoot | undefined {
  if (!firstSegment) return undefined
  const normalizedAlias = firstSegment.toLocaleLowerCase()
  return documentRoots.find((documentRoot) => (
    linkNamespaceSlug(undefined, documentRoot.path).toLocaleLowerCase() === normalizedAlias
    && documentRoot.available !== false
  ))
}

function sourceFolder(sourceEntry: FileEntry | undefined, documentRootPath: string): string {
  if (!sourceEntry) return ''
  const sourceStem = relativePathStem(sourceEntry.path, documentRootPath)
  return sourceStem.split('/').slice(0, -1).join('/')
}

function titleFromTarget(target: string): string {
  return wikilinkDisplay(target.replace(/\.md$/iu, ''))
}

function parseCreationTarget(target: string): ParsedCreationTarget | null {
  const rawTarget = wikilinkTarget(target).trim().replace(/\.md$/iu, '')
  const segments = normalizedTargetSegments(rawTarget)
  if (segments.length === 0) return null
  return {
    hasPathQualifier: rawTarget.replace(/\\/gu, '/').includes('/'),
    segments,
  }
}

function resolveSourceDocumentRootPath(sourceEntry: FileEntry | undefined, fallbackDocumentRootPath: string): string {
  return sourceEntry?.workspace?.path ?? fallbackDocumentRootPath
}

function resolveTargetFolder({
  explicitFolder,
  explicitDocumentRoot,
  hasPathQualifier,
  sourceEntry,
  sourceDocumentRootPath,
}: {
  explicitFolder: string
  explicitDocumentRoot: DocumentRoot | undefined
  hasPathQualifier: boolean
  sourceEntry: FileEntry | undefined
  sourceDocumentRootPath: string
}): string {
  if (explicitDocumentRoot) return explicitFolder
  if (explicitFolder) return explicitFolder
  if (hasPathQualifier) return ''
  return sourceFolder(sourceEntry, sourceDocumentRootPath)
}

function resolveCreationTarget(
  parsed: ParsedCreationTarget,
  sourceEntry: FileEntry | undefined,
  fallbackDocumentRootPath: string,
  documentRoots: readonly DocumentRoot[],
): ResolvedCreationTarget | null {
  const sourceDocumentRootPath = resolveSourceDocumentRootPath(sourceEntry, fallbackDocumentRootPath)
  const explicitDocumentRoot = matchingDocumentRoot(parsed.segments[0], documentRoots)
  const targetSegments = explicitDocumentRoot ? parsed.segments.slice(1) : parsed.segments
  if (targetSegments.length === 0) return null

  const explicitFolder = targetSegments.slice(0, -1).join('/')
  return {
    destinationDocumentRootPath: explicitDocumentRoot?.path ?? sourceDocumentRootPath,
    folderPath: resolveTargetFolder({
      explicitFolder,
      explicitDocumentRoot,
      hasPathQualifier: parsed.hasPathQualifier,
      sourceEntry,
      sourceDocumentRootPath,
    }),
    targetTitle: titleFromTarget(targetSegments.at(-1) ?? ''),
  }
}

function documentRelativePath(folderPath: string, title: string): string {
  const normalizedFolder = normalizeDocumentRelativePath(folderPath)
  const filename = `${slugifyDocumentStem(title)}.md`
  return normalizedFolder ? `${normalizedFolder}/${filename}` : filename
}

export function resolveWikilinkCreationRequest({
  fallbackDocumentRootPath,
  sourceEntry,
  target,
  documentRoots = [],
}: ResolveWikilinkCreationRequestOptions): WikilinkCreationRequest | null {
  const parsed = parseCreationTarget(target)
  if (!parsed) return null
  const resolved = resolveCreationTarget(parsed, sourceEntry, fallbackDocumentRootPath, documentRoots)
  if (!resolved) return null

  return {
    destination: {
      relativePath: documentRelativePath(resolved.folderPath, resolved.targetTitle),
      documentRootPath: resolved.destinationDocumentRootPath,
    },
    title: resolved.targetTitle,
  }
}
