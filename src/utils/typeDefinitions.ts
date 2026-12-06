import type { FileEntry } from '../types'

const NO_WORKSPACE_KEY = '__ink_no_workspace__'

interface TypeNameQuery {
  type: string
}

interface WorkspacePathQuery {
  path?: string | null
}

interface TypeDefinitionLookup {
  entries: FileEntry[]
  type: string
  typeEntryPath?: string
}

interface WorkspaceTypeDefinitionLookup {
  entries: FileEntry[]
  type: string
  workspacePath: string
}

export function normalizeTypeName({ type }: TypeNameQuery): string {
  return type.trim().toLowerCase()
}

export function typeWorkspaceKey({ path }: WorkspacePathQuery): string {
  const normalizedPath = path?.trim()
  return normalizedPath?.length ? normalizedPath : NO_WORKSPACE_KEY
}

export function entryTypeWorkspaceKey(entry: Pick<FileEntry, 'workspace'>): string {
  return typeWorkspaceKey({ path: entry.workspace?.path })
}

export function isMarkdownEntry(entry: Pick<FileEntry, 'fileKind'>): boolean {
  return entry.fileKind === 'markdown' || !entry.fileKind
}

export function isActiveTypeDefinition(entry: FileEntry): boolean {
  return isMarkdownEntry(entry) && entry.isA === 'Type' && !entry.archived
}

export function isTypeDefinitionForName(entry: FileEntry, query: TypeNameQuery): boolean {
  return isActiveTypeDefinition(entry) && normalizeTypeName({ type: entry.title }) === normalizeTypeName(query)
}

export function findTypeDefinition({
  entries,
  type,
  typeEntryPath,
}: TypeDefinitionLookup): FileEntry | null {
  if (typeEntryPath) {
    const entry = entries.find((candidate) => candidate.path === typeEntryPath)
    return entry && isActiveTypeDefinition(entry) ? entry : null
  }
  const key = normalizeTypeName({ type })
  if (!key) return null
  return entries.find((entry) => isTypeDefinitionForName(entry, { type: key })) ?? null
}

export function findTypeDefinitionForWorkspace({
  entries,
  type,
  workspacePath,
}: WorkspaceTypeDefinitionLookup): FileEntry | null {
  const key = normalizeTypeName({ type })
  if (!key) return null
  return entries.find((entry) => (
    isTypeDefinitionForName(entry, { type: key })
      && entry.workspace?.path === workspacePath
  )) ?? null
}
