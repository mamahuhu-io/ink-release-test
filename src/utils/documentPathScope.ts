import { filePathsMatch } from './filePathIdentity'

export interface DocumentWriteScope {
  directories: readonly string[]
  files: readonly string[]
}

export type PersistenceScope = string | readonly string[] | DocumentWriteScope

function normalizeContainmentPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

function tildeRootSuffix(path: string): string | null {
  if (path === '~') return ''
  return path.startsWith('~/') ? path.slice(1) : null
}

function expandTildeRootFromTarget(targetPath: string, rootPath: string): string {
  const suffix = tildeRootSuffix(rootPath)
  if (suffix === null || suffix === '') return rootPath
  const suffixIndex = targetPath.indexOf(suffix)
  return suffixIndex > 0 ? `${targetPath.slice(0, suffixIndex)}${suffix}` : rootPath
}

function compareContainmentPath(path: string, documentRootPath: string): [string, string] {
  const normalizedPath = normalizeContainmentPath(path)
  const normalizedRootPath = expandTildeRootFromTarget(
    normalizedPath,
    normalizeContainmentPath(documentRootPath),
  )
  const hasWindowsDrive = /^[a-z]:/i.test(normalizedPath) || /^[a-z]:/i.test(normalizedRootPath)
  return hasWindowsDrive
    ? [normalizedPath.toLowerCase(), normalizedRootPath.toLowerCase()]
    : [normalizedPath, normalizedRootPath]
}

export function isPathInsideDocumentRoot(path: string, documentRootPath: string): boolean {
  const trimmedRootPath = documentRootPath.trim()
  if (!trimmedRootPath) return true
  const [targetPath, rootPath] = compareContainmentPath(path, trimmedRootPath)
  if (!rootPath || !targetPath) return false
  return targetPath === rootPath || targetPath.startsWith(`${rootPath}/`)
}

export function canWriteDocumentPath(path: string, scope: PersistenceScope): boolean {
  if (typeof scope !== 'string' && 'directories' in scope) {
    return scope.files.some(file => filePathsMatch(path, file))
      || scope.directories.some(root => root.trim() && isPathInsideDocumentRoot(path, root))
  }
  if (typeof scope !== 'string') {
    return scope.some((candidate) => canWriteDocumentPath(path, candidate))
  }
  return isPathInsideDocumentRoot(path, scope)
}
