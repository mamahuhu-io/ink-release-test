import type { DocumentRoot } from '../models/documentRoots'
import { labelFromWorkspacePath, workspaceLabelFromDocumentRoot } from './workspaces'

export interface GitRepositoryOption {
  path: string
  label: string
}

interface GitRepositoryOptionsInput {
  documentRootPath: string
  roots: readonly DocumentRoot[]
}

export function activeGitRepositories({ documentRootPath, roots }: GitRepositoryOptionsInput): GitRepositoryOption[] {
  if (!documentRootPath.trim()) return []
  const root = roots.find(candidate => candidate.path === documentRootPath)
  return [{
    path: documentRootPath,
    label: root ? workspaceLabelFromDocumentRoot(root) : labelFromWorkspacePath(documentRootPath),
  }]
}

export function validGitRepositoryPath(
  path: string | null | undefined,
  repositories: readonly GitRepositoryOption[],
  fallbackPath: string,
): string {
  if (path && repositories.some((repository) => repository.path === path)) return path
  if (repositories.some((repository) => repository.path === fallbackPath)) return fallbackPath
  return repositories[0]?.path ?? fallbackPath
}

export function gitRepositoryLabel(
  path: string,
  repositories: readonly GitRepositoryOption[],
): string {
  return repositories.find((repository) => repository.path === path)?.label ?? labelFromWorkspacePath(path)
}
