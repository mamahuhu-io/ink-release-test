import { normalizeFilePathSeparators } from './filePathIdentity'

interface DocumentPathIdentity {
  anchor: string
  segments: string[]
}

function networkAnchor(path: string): string | null {
  const match = path.match(/^\/\/([^/]+)\/([^/]+)(?:\/|$)/u)
  if (!match || match.slice(1).some(part => part === '.' || part === '..')) return null
  return match[0]
}

function resolvedSegments(path: string): string[] | null {
  const segments: string[] = []
  for (const segment of path.split('/').filter(part => part && part !== '.')) {
    if (segment !== '..') segments.push(segment)
    else if (segments.length > 0) segments.pop()
    else return null
  }
  return segments
}

function documentPathIdentity(path: string): DocumentPathIdentity | null {
  if (path.includes('\0')) return null
  const normalized = normalizeFilePathSeparators(path)
  const prefix = normalized.startsWith('//')
    ? networkAnchor(normalized)
    : normalized.match(/^(?:[a-z]:)?\//iu)?.[0]
  if (!prefix) return null
  const segments = resolvedSegments(normalized.slice(prefix.length))
  if (!segments) return null
  if (prefix !== '/') {
    return { anchor: prefix.replace(/\/$/u, '').toLowerCase(), segments: segments.map(part => part.toLowerCase()) }
  }
  if (segments[0] === 'private' && segments[1] === 'tmp') segments.shift()
  return { anchor: '/', segments }
}

function containsDocument(root: DocumentPathIdentity, document: DocumentPathIdentity): boolean {
  return root.anchor === document.anchor
    && root.segments.length < document.segments.length
    && root.segments.every((segment, index) => segment === document.segments.at(index))
}

/** Lexical ownership only; native filesystem checks remain authoritative. */
export function documentRootForPath(path: string, roots: readonly string[]): string | null {
  const document = documentPathIdentity(path)
  if (!document) return null
  let selected: string | null = null
  let depth = -1
  for (const root of roots) {
    const identity = documentPathIdentity(root)
    if (identity && identity.segments.length > depth && containsDocument(identity, document)) {
      selected = root
      depth = identity.segments.length
    }
  }
  return selected
}
