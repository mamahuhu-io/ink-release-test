export type FilePath = string
export type DocumentRootPath = string
export type DocumentRelativePath = string

type PathLike = FilePath | null | undefined
type ItemWithFilePath = { path: FilePath }

function stripWindowsExtendedPathPrefix(path: FilePath): FilePath {
  return path
    .replace(/^\\\\\?\\UNC\\/iu, '//')
    .replace(/^\\\\\?\\/u, '')
}

export function normalizeFilePathSeparators(path: FilePath): FilePath {
  return stripWindowsExtendedPathPrefix(path).replaceAll('\\', '/')
}

export function normalizeFilePathForIdentity(path: FilePath): FilePath {
  return normalizeFilePathSeparators(path)
    .replace(/^\/private\/tmp(?=\/|$)/u, '/tmp')
    .replace(/\/+$/u, '')
}

export function normalizeFilePathForCollision(path: FilePath): FilePath {
  return normalizeFilePathForIdentity(path).toLocaleLowerCase()
}

export function filePathsMatch(leftPath: PathLike, rightPath: PathLike): boolean {
  if (!leftPath || !rightPath) return false
  return normalizeFilePathForIdentity(leftPath) === normalizeFilePathForIdentity(rightPath)
}

export function filePathsCollide(leftPath: PathLike, rightPath: PathLike): boolean {
  if (!leftPath || !rightPath) return false
  return normalizeFilePathForCollision(leftPath) === normalizeFilePathForCollision(rightPath)
}

export function findByFilePath<T extends ItemWithFilePath>(items: readonly T[], path: PathLike): T | undefined {
  if (!path) return undefined
  return items.find((item) => filePathsMatch(item.path, path))
}

export function findByCollidingFilePath<T extends ItemWithFilePath>(items: readonly T[], path: PathLike): T | undefined {
  if (!path) return undefined
  return items.find((item) => filePathsCollide(item.path, path))
}

export function filePathFilename(path: FilePath): string {
  const normalized = normalizeFilePathSeparators(path).replace(/\/+$/u, '')
  return normalized.split('/').filter(Boolean).at(-1) ?? normalized
}

export function normalizeDocumentRelativePath(path: DocumentRelativePath): DocumentRelativePath {
  return normalizeFilePathSeparators(path.trim()).replace(/^\/+|\/+$/gu, '')
}

export function documentRelativePathLabel(path: DocumentRelativePath): string {
  const normalized = normalizeDocumentRelativePath(path)
  return normalized.split('/').filter(Boolean).at(-1) ?? normalized
}

export function joinDocumentRootPath(documentRootPath: DocumentRootPath, relativePath: DocumentRelativePath): FilePath {
  const root = documentRootPath.replace(/[\\/]+$/u, '') || '/'
  const child = normalizeDocumentRelativePath(relativePath)
  if (!child) return root
  return root === '/' ? `/${child}` : `${root}/${child}`
}
