import type { FileEntry, WorkspaceIdentity } from '../types'
import type { DocumentRoot } from '../models/documentRoots'
import { WORKSPACE_COLORS } from './workspaceColors'
import { workspaceStringValue } from './workspacePaths'

export { WORKSPACE_COLORS }
export type WorkspaceColor = typeof WORKSPACE_COLORS[number]

interface WorkspaceLabelInput {
  label: string
}

function slugifyWorkspaceAlias({ label }: WorkspaceLabelInput): string {
  const normalized = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'workspace'
}

export function labelFromWorkspacePath(path: string | null | undefined): string {
  return workspaceStringValue(path).split(/[\\/]/).filter(Boolean).pop() || 'Workspace'
}

function shortLabelFromLabel({ label }: WorkspaceLabelInput): string {
  const words = label.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'W'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return words.slice(0, 2).map((word) => word[0].toUpperCase()).join('')
}

function workspaceShortLabelFromDocumentRoot(documentRoot: Pick<DocumentRoot, 'shortLabel'>, label: string): string {
  const customShortLabel = workspaceStringValue(documentRoot.shortLabel).trim().toUpperCase().slice(0, 3)
  return customShortLabel || shortLabelFromLabel({ label })
}

export function linkNamespaceSlug(namespace: string | null | undefined, path: string): string {
  const name = workspaceStringValue(namespace).trim()
  return slugifyWorkspaceAlias({ label: name || labelFromWorkspacePath(path) })
}

export function workspaceLabelFromDocumentRoot(documentRoot: Pick<DocumentRoot, 'label' | 'path'>): string {
  return workspaceStringValue(documentRoot.label).trim() || labelFromWorkspacePath(documentRoot.path)
}

export function workspaceIdentityFromDocumentRoot(
  documentRoot: DocumentRoot,
): WorkspaceIdentity {
  const path = workspaceStringValue(documentRoot.path)
  const label = workspaceLabelFromDocumentRoot(documentRoot)
  const alias = linkNamespaceSlug(undefined, path)
  return {
    id: alias,
    label,
    alias,
    path,
    shortLabel: workspaceShortLabelFromDocumentRoot(documentRoot, label),
    color: documentRoot.color ?? null,
    icon: documentRoot.icon ?? null,
    available: documentRoot.available !== false,
  }
}

export function workspaceForEntry(entry: Pick<FileEntry, 'workspace' | 'path'>): WorkspaceIdentity | null {
  return entry.workspace ?? null
}

export function workspacePathForEntry(entry: Pick<FileEntry, 'workspace'>): string | undefined {
  return entry.workspace?.path
}

export function documentRootPathForEntry(entry: Pick<FileEntry, 'workspace'>, fallbackDocumentRootPath: string): string {
  return workspacePathForEntry(entry) ?? fallbackDocumentRootPath
}

export function workspaceLabelForEntry(entry: Pick<FileEntry, 'workspace'>): string | null {
  return entry.workspace?.label ?? null
}

export function filterEntriesToVisibleWorkspaces(
  entries: FileEntry[],
  visiblePaths: readonly string[] | undefined,
): FileEntry[] {
  if (!visiblePaths) return entries
  const visiblePathSet = new Set(visiblePaths)
  return entries.filter((entry) => {
    const workspacePath = workspacePathForEntry(entry)
    return !workspacePath || visiblePathSet.has(workspacePath)
  })
}

export function workspaceDisplayPrefix(entry: Pick<FileEntry, 'workspace'>): string | null {
  const workspace = entry.workspace ?? null
  return workspace ? `${workspace.label} / ` : null
}
