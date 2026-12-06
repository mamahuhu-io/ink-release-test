import { documentRootForPath } from './documentPaths'
import { normalizeFilePathSeparators } from './filePathIdentity'

/** Ancestry for relative document operations; this is never a directory grant. */
export function documentDirectory(path: string, roots: readonly string[] = []): string {
  const root = documentRootForPath(path, roots)
  if (root) return root
  const normalized = normalizeFilePathSeparators(path)
  const separator = normalized.lastIndexOf('/')
  if (separator === 2 && /^[a-z]:/iu.test(normalized)) return normalized.slice(0, 3)
  return normalized.slice(0, separator) || '/'
}
