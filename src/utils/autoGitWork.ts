import type { GitRemoteStatus, ModifiedFile } from '../types'

interface AutoGitWorkInput {
  activeRemoteStatus?: GitRemoteStatus | null
  activeDocumentRootPath: string
  modifiedFiles: ModifiedFile[]
  repositoryPaths: string[]
  remoteStatusForRepository: (path: string) => GitRemoteStatus | null
}

function pushableAhead(status: GitRemoteStatus | null | undefined): number | null {
  return status?.hasRemote === true && status.ahead > 0 ? status.ahead : null
}

function modifiedFileSignature(file: ModifiedFile): string {
  return `${file.documentRootPath ?? ''}:${file.relativePath}:${file.status}`
}

function pushableRepositorySignature(
  path: string,
  remoteStatusForRepository: (path: string) => GitRemoteStatus | null,
): string | null {
  const status = remoteStatusForRepository(path)
  const ahead = pushableAhead(status)
  return ahead === null ? null : `${path}:${ahead}`
}

function activeRemoteSignature({
  activeRemoteStatus,
  activeDocumentRootPath,
  repositoryPaths,
}: Pick<AutoGitWorkInput, 'activeRemoteStatus' | 'activeDocumentRootPath' | 'repositoryPaths'>): string | null {
  const ahead = pushableAhead(activeRemoteStatus)
  if (ahead === null) return null
  if (repositoryPaths.includes(activeDocumentRootPath)) return null
  return `${activeDocumentRootPath}:${ahead}`
}

export function autoGitWorkSignature({
  activeRemoteStatus,
  activeDocumentRootPath,
  modifiedFiles,
  repositoryPaths,
  remoteStatusForRepository,
}: AutoGitWorkInput): string {
  return [
    ...modifiedFiles.map(modifiedFileSignature),
    ...repositoryPaths.map((path) => pushableRepositorySignature(path, remoteStatusForRepository)),
    activeRemoteSignature({ activeRemoteStatus, activeDocumentRootPath, repositoryPaths }),
  ]
    .filter((part): part is string => Boolean(part))
    .sort()
    .join('|')
}

export function hasAutoGitWork(input: AutoGitWorkInput): boolean {
  return autoGitWorkSignature(input).length > 0
}
