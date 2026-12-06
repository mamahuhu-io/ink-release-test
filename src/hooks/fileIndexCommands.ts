import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FolderNode, GitPushResult, FileEntry, ViewFile } from '../types'
import type { DocumentRoot } from '../models/documentRoots'
import { normalizeFileEntries, normalizeViewFiles } from '../utils/fileIndexNormalization'
import {
  isNonBlankWorkspacePath,
  workspacePathOrEmpty,
} from '../utils/workspacePaths'
import { workspaceIdentityFromDocumentRoot } from '../utils/workspaces'

interface TauriCallOptions {
  command: string
  tauriArgs: Record<string, unknown>
  mockArgs?: Record<string, unknown>
}

interface DocumentRootOptions {
  documentRootPath: string
}

interface EmptyResultReloadOptions {
  forceReload?: boolean
  reloadIfEmpty?: boolean
}

type FileIndexLoadOptions = DocumentRootOptions & EmptyResultReloadOptions

interface SelectedRootIndexOptions extends DocumentRootOptions, EmptyResultReloadOptions {
  includeFallbackDocumentRoot?: boolean
  documentRoots?: DocumentRoot[]
}

type SelectedRootFoldersOptions = SelectedRootIndexOptions
type SelectedRootViewsOptions = SelectedRootIndexOptions

type WorkspaceEntryLoadOptions = EmptyResultReloadOptions

interface CommitWithPushOptions extends DocumentRootOptions {
  message: string
}

interface LoadedFileIndexData {
  entries: FileEntry[]
}

export interface LoadedStartupFileIndexData extends LoadedFileIndexData {
  reconciliation: Promise<FileEntry[]> | null
  source: 'scan' | 'snapshot'
}

interface LoadedDocumentCollections {
  folders: FolderNode[]
  views: ViewFile[]
}

export function hasDocumentRootPath({ documentRootPath }: DocumentRootOptions): boolean {
  return isNonBlankWorkspacePath(documentRootPath)
}

export function tauriCall<T>({ command, tauriArgs, mockArgs }: TauriCallOptions): Promise<T> {
  return isTauri() ? invoke<T>(command, tauriArgs) : mockInvoke<T>(command, mockArgs ?? tauriArgs)
}

export async function checkDocumentRootAvailability({ documentRootPath }: DocumentRootOptions): Promise<boolean | null> {
  if (!hasDocumentRootPath({ documentRootPath })) return false

  try {
    return await tauriCall<boolean>({
      command: 'check_document_root_exists',
      tauriArgs: { path: documentRootPath },
    })
  } catch {
    return null
  }
}

function loadFileEntriesWithCommand({ documentRootPath, command }: DocumentRootOptions & { command: string }): Promise<FileEntry[]> {
  return tauriCall<unknown>({ command, tauriArgs: { path: documentRootPath } })
    .then((entries) => normalizeFileEntries(entries, documentRootPath))
}

function availableRootPath(root: DocumentRoot): string | null {
  const path = workspacePathOrEmpty(root.path)
  if (!path || root.available === false) return null
  return path
}

function shouldReloadEmptyResult(entries: FileEntry[], options: EmptyResultReloadOptions): boolean {
  return entries.length === 0 && options.reloadIfEmpty === true && !options.forceReload && isTauri()
}

function shouldAddFallbackRoot(
  byPath: Map<string, DocumentRoot>,
  fallbackPath: string,
  includeFallbackDocumentRoot: boolean,
): boolean {
  if (!includeFallbackDocumentRoot || !fallbackPath) return false
  return !byPath.has(fallbackPath)
}

function loadWorkspaceEntriesWithCommand(
  documentRoot: DocumentRoot,
  command: 'list_document_files' | 'refresh_document_index',
): Promise<FileEntry[]> {
  const workspace = workspaceIdentityFromDocumentRoot(documentRoot)
  return tauriCall<unknown>({ command, tauriArgs: { path: documentRoot.path } })
    .then((entries) => normalizeFileEntries(entries, documentRoot.path, workspace))
}

export function loadWorkspaceEntries(
  documentRoot: DocumentRoot,
  options: WorkspaceEntryLoadOptions = {},
): Promise<FileEntry[]> {
  const command = options.forceReload && isTauri() ? 'refresh_document_index' : 'list_document_files'
  return loadWorkspaceEntriesWithCommand(documentRoot, command)
    .then((entries) => shouldReloadEmptyResult(entries, options)
      ? loadWorkspaceEntriesWithCommand(documentRoot, 'refresh_document_index')
      : entries)
}

function selectedDocumentRoots({ documentRootPath, documentRoots = [], includeFallbackDocumentRoot = true }: SelectedRootIndexOptions): DocumentRoot[] {
  const byPath = new Map<string, DocumentRoot>()
  for (const documentRoot of documentRoots) {
    const path = availableRootPath(documentRoot)
    if (!path) continue
    byPath.set(path, { ...documentRoot, path })
  }
  const fallbackPath = workspacePathOrEmpty(documentRootPath)
  if (shouldAddFallbackRoot(byPath, fallbackPath, includeFallbackDocumentRoot)) {
    byPath.set(fallbackPath, { label: fallbackPath.split('/').filter(Boolean).pop() || 'Workspace', path: fallbackPath, available: true })
  }
  return [...byPath.values()]
}

function loadSelectedRootEntries(options: SelectedRootIndexOptions): Promise<FileEntry[]> {
  const rootsToIndex = selectedDocumentRoots(options)
  if (rootsToIndex.length <= 1) {
    const onlyDocumentRoot = rootsToIndex[0]
    return onlyDocumentRoot
      ? loadWorkspaceEntries(onlyDocumentRoot, {
        forceReload: options.forceReload,
        reloadIfEmpty: options.reloadIfEmpty,
      })
      : loadFileEntries({ documentRootPath: options.documentRootPath, reloadIfEmpty: options.reloadIfEmpty })
  }
  return Promise.all(rootsToIndex.map((documentRoot) => (
    loadWorkspaceEntries(documentRoot, {
      forceReload: options.forceReload,
      reloadIfEmpty: options.reloadIfEmpty,
    })
  )))
    .then((groups) => groups.flat())
}

function attachFolderRootPath(folders: FolderNode[], rootPath: string): FolderNode[] {
  return folders.map((folder) => ({
    ...folder,
    rootPath,
    children: attachFolderRootPath(folder.children, rootPath),
  }))
}

function attachViewRootPath(
  views: ViewFile[],
  documentRoot: DocumentRoot,
): ViewFile[] {
  const workspace = workspaceIdentityFromDocumentRoot(documentRoot)
  return views.map((view) => ({
    ...view,
    rootPath: documentRoot.path,
    workspace,
  }))
}

function loadFileEntries({
  documentRootPath,
  forceReload = true,
  reloadIfEmpty = false,
}: FileIndexLoadOptions): Promise<FileEntry[]> {
  const command = forceReload && isTauri() ? 'refresh_document_index' : 'list_document_files'
  return loadFileEntriesWithCommand({ documentRootPath, command })
    .then((entries) => shouldReloadEmptyResult(entries, { forceReload, reloadIfEmpty })
      ? loadFileEntriesWithCommand({ documentRootPath, command: 'refresh_document_index' })
      : entries)
}

export function reloadFileEntries({ documentRootPath, documentRoots }: SelectedRootIndexOptions): Promise<FileEntry[]> {
  if (documentRoots?.length) return loadSelectedRootEntries({ documentRootPath, documentRoots, forceReload: true })
  return loadFileEntriesWithCommand({ documentRootPath, command: 'refresh_document_index' })
}

export function loadDocumentFolders({ documentRootPath }: DocumentRootOptions): Promise<FolderNode[]> {
  return tauriCall<FolderNode[]>({ command: 'list_document_folders', tauriArgs: { path: documentRootPath } })
}

export async function loadSelectedRootFolders(options: SelectedRootFoldersOptions): Promise<FolderNode[]> {
  const rootsToIndex = selectedDocumentRoots(options)
  if (rootsToIndex.length === 0) return []
  if (rootsToIndex.length === 1) {
    const [documentRoot] = rootsToIndex
    if (documentRoot.path === options.documentRootPath) return loadDocumentFolders({ documentRootPath: documentRoot.path })

    const identity = workspaceIdentityFromDocumentRoot(documentRoot)
    const children = await loadDocumentFolders({ documentRootPath: documentRoot.path })
      .then((folders) => attachFolderRootPath(folders ?? [], documentRoot.path))
      .catch(() => [] as FolderNode[])
    return [{
      name: identity.label,
      path: '',
      rootPath: documentRoot.path,
      children,
    }]
  }

  const folderGroups = await Promise.all(rootsToIndex.map(async (documentRoot) => {
    const identity = workspaceIdentityFromDocumentRoot(documentRoot)
    const children = await loadDocumentFolders({ documentRootPath: documentRoot.path })
      .then((folders) => attachFolderRootPath(folders ?? [], documentRoot.path))
      .catch(() => [] as FolderNode[])
    return {
      name: identity.label,
      path: '',
      rootPath: documentRoot.path,
      children,
    }
  }))

  return folderGroups
}

export function loadSavedViews({ documentRootPath }: DocumentRootOptions): Promise<ViewFile[]> {
  return tauriCall<unknown>({ command: 'list_views', tauriArgs: { documentRootPath } })
    .then(normalizeViewFiles)
}

export async function loadSelectedRootViews(options: SelectedRootViewsOptions): Promise<ViewFile[]> {
  const rootsToIndex = selectedDocumentRoots(options)
  if (rootsToIndex.length === 0) return []
  if (rootsToIndex.length === 1 && rootsToIndex[0].path === options.documentRootPath) {
    return loadSavedViews({ documentRootPath: options.documentRootPath })
  }

  const viewGroups = await Promise.all(rootsToIndex.map(async (documentRoot) => {
    const views = await loadSavedViews({ documentRootPath: documentRoot.path }).catch(() => [] as ViewFile[])
    return attachViewRootPath(views ?? [], documentRoot)
  }))
  return viewGroups.flat()
}

export async function loadFileIndexData({
  documentRootPath,
  documentRoots,
  forceReload,
  reloadIfEmpty,
}: SelectedRootIndexOptions): Promise<LoadedFileIndexData> {
  if (!isTauri()) console.info('[mock] Using mock Tauri data for browser testing')
  const entries = documentRoots?.length
    ? await loadSelectedRootEntries({ documentRootPath, documentRoots, forceReload, reloadIfEmpty })
    : await loadFileEntries({ documentRootPath, forceReload, reloadIfEmpty })
  console.log('Document scan complete')
  return { entries }
}

export async function loadStartupFileIndexData(options: SelectedRootIndexOptions): Promise<LoadedStartupFileIndexData> {
  if (!isTauri() || options.forceReload) {
    const { entries } = await loadFileIndexData(options)
    return { entries, reconciliation: null, source: 'scan' }
  }

  const snapshot = await tauriCall<unknown | null>({
    command: 'read_document_index_snapshot',
    tauriArgs: { path: options.documentRootPath },
  })
  if (snapshot === null || snapshot === undefined) {
    const { entries } = await loadFileIndexData(options)
    return { entries, reconciliation: null, source: 'scan' }
  }

  const activeDocumentRoot = options.documentRoots?.find((documentRoot) => documentRoot.path === options.documentRootPath)
  const workspace = activeDocumentRoot
    ? workspaceIdentityFromDocumentRoot(activeDocumentRoot)
    : undefined
  const entries = normalizeFileEntries(snapshot, options.documentRootPath, workspace)
  const reconciliation = activeDocumentRoot
    ? loadWorkspaceEntries(activeDocumentRoot)
    : loadFileEntries({ documentRootPath: options.documentRootPath, forceReload: false })
  return { entries, reconciliation, source: 'snapshot' }
}

async function loadSavedViewsForRoots(options: SelectedRootIndexOptions): Promise<ViewFile[]> {
  if (options.documentRoots?.length) {
    return loadSelectedRootViews(options)
  }
  return loadSavedViews({ documentRootPath: options.documentRootPath })
}

async function loadListOrEmpty<T>(loader: () => Promise<T[]>): Promise<T[]> {
  return loader().catch(() => [])
}

export async function loadDocumentCollections(options: SelectedRootIndexOptions): Promise<LoadedDocumentCollections> {
  const [folders, views] = await Promise.all([
    loadListOrEmpty<FolderNode>(() => loadDocumentFolders({ documentRootPath: options.documentRootPath })),
    loadListOrEmpty(() => loadSavedViewsForRoots(options)),
  ])

  return {
    folders: folders ?? [],
    views: views ?? [],
  }
}

export async function commitWithPush({ documentRootPath, message }: CommitWithPushOptions): Promise<GitPushResult> {
  if (!isTauri()) {
    await mockInvoke<string>('git_commit', { documentRootPath, message })
    return mockInvoke<GitPushResult>('git_push', { documentRootPath })
  }
  await invoke<string>('git_commit', { documentRootPath, message })
  return invoke<GitPushResult>('git_push', { documentRootPath })
}
