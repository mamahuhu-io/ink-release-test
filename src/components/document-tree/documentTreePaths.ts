export function normalizedDocumentPath(path: string): string {
  return path.replaceAll('\\', '/').replace(/[/]+$/, '')
}

type RelativeDocumentPath = string | null

export function relativeDocumentPath(path: string, root: string): RelativeDocumentPath {
  const prefix = normalizedDocumentPath(root) + '/'
  const normalized = normalizedDocumentPath(path)
  return normalized.startsWith(prefix) ? normalized.slice(prefix.length) : null
}

export function parentDocumentPath(path: string): string {
  const lastSlash = path.lastIndexOf('/')
  return lastSlash < 0 ? '' : path.slice(0, lastSlash)
}

export function documentAncestors(path: string): string[] {
  const segments = path.split('/')
  return segments.slice(0, -1).map((_, index) => segments.slice(0, index).join('/'))
    .concat(parentDocumentPath(path))
}
