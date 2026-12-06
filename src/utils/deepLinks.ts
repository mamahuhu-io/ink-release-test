import type { FileEntry } from '../types'
import { joinDocumentRootPath, normalizeFilePathForCollision, normalizeFilePathForIdentity, normalizeFilePathSeparators } from './filePathIdentity'
import { linkNamespaceSlug } from './workspaces'

export const INK_DEEP_LINK_SCHEME = 'ink'

export interface DeepLinkDocumentRoot {
  alias?: string | null
  available?: boolean | null
  label?: string | null
  path: string
}

export type DeepLinkParseError = 'invalid_scheme' | 'missing_document_root' | 'missing_path' | 'malformed_url' | 'unsafe_path'
export type DeepLinkOpenError = DeepLinkParseError | 'unknown_document_root' | 'ambiguous_document_root' | 'unavailable_document_root' | 'missing_file'
export type DeepLinkBuildError = 'unknown_document_root' | 'unavailable_document_root' | 'outside_document_root' | 'unsafe_path'

export type ParsedInkDeepLink =
  | { ok: true; relativePath: string; slug: string; url: string }
  | { ok: false; error: DeepLinkParseError }

export type ResolvedInkDeepLink =
  | { ok: true; absolutePath: string; relativePath: string; documentRoot: DeepLinkDocumentRoot }
  | { ok: false; error: DeepLinkOpenError }

export type BuiltInkDeepLink =
  | { ok: true; url: string }
  | { ok: false; error: DeepLinkBuildError }

interface InkDeepLinkInput {
  rawUrl: string
}

interface DocumentRootRelativePathInput {
  path: string
}

interface DocumentRootItemPathInput {
  itemPath: string
  documentRootPath: string
}

interface DocumentRootPathLookupInput {
  documentRootPath: string
  documentRoots: readonly DeepLinkDocumentRoot[]
}

interface DocumentRootSlugLookupInput {
  slug: string
  documentRoots: readonly DeepLinkDocumentRoot[]
}

interface InkDeepLinkResolveInput extends InkDeepLinkInput {
  documentRoots: readonly DeepLinkDocumentRoot[]
}

interface InkDeepLinkBuildInput extends DocumentRootPathLookupInput {
  entry: Pick<FileEntry, 'path'>
}

interface DocumentRootSlugEntry {
  baseSlug: string
  slug: string
  documentRoot: DeepLinkDocumentRoot
}

function normalizedDocumentRootPath(documentRoot: Pick<DeepLinkDocumentRoot, 'path'>): string {
  return normalizeFilePathForCollision(documentRoot.path)
}

function uniqueDocumentRoots(documentRoots: readonly DeepLinkDocumentRoot[]): DeepLinkDocumentRoot[] {
  const byPath = new Map<string, DeepLinkDocumentRoot>()
  for (const documentRoot of documentRoots) {
    const key = normalizedDocumentRootPath(documentRoot)
    if (!key || byPath.has(key)) continue
    byPath.set(key, documentRoot)
  }
  return [...byPath.values()]
}

function stablePathHash({ path }: Pick<DeepLinkDocumentRoot, 'path'>): string {
  let hash = 0x811c9dc5
  for (const char of normalizeFilePathForCollision(path)) {
    hash ^= char.codePointAt(0) ?? 0
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36).padStart(6, '0').slice(-6)
}

function baseSlugForDocumentRoot(documentRoot: DeepLinkDocumentRoot): string {
  return linkNamespaceSlug(documentRoot.alias ?? documentRoot.label ?? '', documentRoot.path)
}

export function documentRootDeepLinkSlug(documentRoot: DeepLinkDocumentRoot, allDocumentRoots: readonly DeepLinkDocumentRoot[]): string {
  const baseSlug = baseSlugForDocumentRoot(documentRoot)
  const matchingBaseSlugs = uniqueDocumentRoots(allDocumentRoots)
    .filter((candidate) => baseSlugForDocumentRoot(candidate) === baseSlug)
  return matchingBaseSlugs.length > 1 ? `${baseSlug}-${stablePathHash(documentRoot)}` : baseSlug
}

function documentRootSlugEntries(documentRoots: readonly DeepLinkDocumentRoot[]): DocumentRootSlugEntry[] {
  const unique = uniqueDocumentRoots(documentRoots)
  return unique.map((documentRoot) => ({
    baseSlug: baseSlugForDocumentRoot(documentRoot),
    slug: documentRootDeepLinkSlug(documentRoot, unique),
    documentRoot,
  }))
}

function encodeRelativePath({ path }: DocumentRootRelativePathInput): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

function decodeRelativePath({ path }: DocumentRootRelativePathInput): string | null {
  const pathname = path
  const encodedPath = pathname.replace(/^\/+/u, '')
  if (!encodedPath) return null

  const segments = encodedPath.split('/')
  const decodedSegments: string[] = []
  for (const segment of segments) {
    if (!segment) return null
    try {
      const decoded = decodeURIComponent(segment)
      if (!isSafePathSegment({ segment: decoded })) return null
      decodedSegments.push(decoded)
    } catch {
      return null
    }
  }
  return decodedSegments.join('/')
}

function rawPathnameForInkUrl({ rawUrl }: InkDeepLinkInput): string | null {
  return rawUrl.match(/^ink:\/\/[^/?#]+(\/[^?#]*)/iu)?.[1] ?? null
}

function isSafePathSegment({ segment }: { segment: string }): boolean {
  return segment.length > 0
    && segment !== '.'
    && segment !== '..'
    && !segment.includes('/')
    && !segment.includes('\\')
}

export function isSafeDocumentRootRelativePath({ path }: DocumentRootRelativePathInput): boolean {
  const normalized = normalizeFilePathSeparators(path).replace(/^\/+|\/+$/gu, '')
  if (!normalized) return false
  return normalized.split('/').every((segment) => isSafePathSegment({ segment }))
}

export function relativePathForDocumentRootItem({ itemPath, documentRootPath }: DocumentRootItemPathInput): string | null {
  const normalizedItemPath = normalizeFilePathForIdentity(itemPath)
  const normalizedDocumentRootPath = normalizeFilePathForIdentity(documentRootPath)
  const documentRootPrefix = `${normalizedDocumentRootPath.replace(/\/+$/u, '')}/`
  if (!normalizedItemPath.toLocaleLowerCase().startsWith(documentRootPrefix.toLocaleLowerCase())) {
    return null
  }

  const relativePath = normalizedItemPath.slice(documentRootPrefix.length)
  return isSafeDocumentRootRelativePath({ path: relativePath }) ? relativePath : null
}

function findDocumentRootByPath({ documentRootPath, documentRoots }: DocumentRootPathLookupInput): DeepLinkDocumentRoot | undefined {
  const targetPath = normalizeFilePathForCollision(documentRootPath)
  return uniqueDocumentRoots(documentRoots).find((documentRoot) => normalizedDocumentRootPath(documentRoot) === targetPath)
}

function resolveDocumentRootForSlug({ slug, documentRoots }: DocumentRootSlugLookupInput): ResolvedInkDeepLink | DeepLinkDocumentRoot {
  const normalizedSlug = slug.trim().toLocaleLowerCase()
  const entries = documentRootSlugEntries(documentRoots)
  const exactSlugMatches = entries.filter((entry) => entry.slug === normalizedSlug)
  if (exactSlugMatches.length > 1) return { ok: false, error: 'ambiguous_document_root' }
  if (exactSlugMatches.length === 1) return resolvedAvailableDocumentRoot(exactSlugMatches[0].documentRoot)

  const baseSlugMatches = entries.filter((entry) => entry.baseSlug === normalizedSlug)
  if (baseSlugMatches.length > 1) return { ok: false, error: 'ambiguous_document_root' }
  if (baseSlugMatches.length === 1) return resolvedAvailableDocumentRoot(baseSlugMatches[0].documentRoot)
  return { ok: false, error: 'unknown_document_root' }
}

function resolvedAvailableDocumentRoot(documentRoot: DeepLinkDocumentRoot): DeepLinkDocumentRoot | ResolvedInkDeepLink {
  return documentRoot.available === false ? { ok: false, error: 'unavailable_document_root' } : documentRoot
}

export function parseInkDeepLink({ rawUrl }: InkDeepLinkInput): ParsedInkDeepLink {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return { ok: false, error: 'malformed_url' }
  }

  if (parsed.protocol !== `${INK_DEEP_LINK_SCHEME}:`) return { ok: false, error: 'invalid_scheme' }
  if (!parsed.hostname) return { ok: false, error: 'missing_document_root' }

  const rawPathname = rawPathnameForInkUrl({ rawUrl })
  if (!rawPathname) return { ok: false, error: 'missing_path' }

  const relativePath = decodeRelativePath({ path: rawPathname })
  if (!relativePath) return { ok: false, error: 'unsafe_path' }
  return { ok: true, relativePath, slug: parsed.hostname, url: rawUrl }
}

export function resolveInkDeepLink({ rawUrl, documentRoots }: InkDeepLinkResolveInput): ResolvedInkDeepLink {
  const parsed = parseInkDeepLink({ rawUrl })
  if (!parsed.ok) return parsed

  const resolvedDocumentRoot = resolveDocumentRootForSlug({ slug: parsed.slug, documentRoots })
  if ('ok' in resolvedDocumentRoot) return resolvedDocumentRoot
  return {
    ok: true,
    absolutePath: joinDocumentRootPath(resolvedDocumentRoot.path, parsed.relativePath),
    relativePath: parsed.relativePath,
    documentRoot: resolvedDocumentRoot,
  }
}

export function buildInkDeepLinkForEntry({
  entry,
  documentRootPath,
  documentRoots,
}: InkDeepLinkBuildInput): BuiltInkDeepLink {
  const documentRoot = findDocumentRootByPath({ documentRootPath, documentRoots })
  if (!documentRoot) return { ok: false, error: 'unknown_document_root' }
  if (documentRoot.available === false) return { ok: false, error: 'unavailable_document_root' }

  const relativePath = relativePathForDocumentRootItem({ itemPath: entry.path, documentRootPath: documentRoot.path })
  if (!relativePath) return { ok: false, error: 'outside_document_root' }
  if (!isSafeDocumentRootRelativePath({ path: relativePath })) return { ok: false, error: 'unsafe_path' }

  const slug = documentRootDeepLinkSlug(documentRoot, documentRoots)
  return {
    ok: true,
    url: `${INK_DEEP_LINK_SCHEME}://${slug}/${encodeRelativePath({ path: relativePath })}`,
  }
}
