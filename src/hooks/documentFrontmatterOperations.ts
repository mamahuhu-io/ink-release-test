import type { MutableRefObject } from 'react'
import type { FileEntry, FrontmatterValue } from '../types'




import { performRename, loadDocumentContent, renameToastMessage, reloadTabsAfterRename, reloadDocumentRootAfterRename } from './useDocumentRename'
import type { FrontmatterOpOptions } from './frontmatterOps'
import { filePathFilename, filePathsMatch } from '../utils/filePathIdentity'



import type { DocumentActionsConfig } from './useDocumentActions'


function isTitleKey(key: string): boolean {
  return key.toLowerCase().replace(/\s+/g, '_') === 'title'
}


function safeString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}


export function entryDisplayLabel(entry: FileEntry): string {
  return safeString(entry.title).trim() || safeString(entry.filename).trim() || 'Note'
}


export interface TitleRenameDeps {
  documentRootPath: string
  tabsRef: React.MutableRefObject<{ entry: FileEntry; content: string }[]>
  reloadDocumentRoot?: () => Promise<unknown>
  replaceEntry?: (oldPath: string, patch: Partial<FileEntry> & { path: string }) => void
  onPathRenamed?: (oldPath: string, newPath: string) => void
  setTabs: React.Dispatch<React.SetStateAction<{ entry: FileEntry; content: string }[]>>
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  setToastMessage: (msg: string | null) => void
  updateTabContent: (path: string, content: string) => void
  onInternalDocumentWrite?: (path: string) => void
}


interface FrontmatterCallbackParams {
  config: DocumentActionsConfig
  path: string
  newContent: string | undefined
}


export function applyFrontmatterCallbacks({ config, path, newContent }: FrontmatterCallbackParams): boolean {
  if (!newContent) return false
  config.onFrontmatterContentChanged?.(path, newContent)
  return true
}


interface RenameAfterTitleChangeParams {
  path: string
  newTitle: string
  deps: TitleRenameDeps
}


interface ApplyTitleRenamePathChangeParams {
  deps: TitleRenameDeps
  newPath: string
  newTitle: string
  path: string
}


function tabPathsExceptRenamed(
  tabs: { entry: FileEntry; content: string }[],
  path: string,
  newPath: string,
): string[] {
  return tabs
    .filter((t) => !filePathsMatch(t.entry.path, path) && !filePathsMatch(t.entry.path, newPath))
    .map((t) => t.entry.path)
}


async function applyTitleRenamePathChange({
  deps,
  newPath,
  newTitle,
  path,
}: ApplyTitleRenamePathChangeParams): Promise<void> {
  const newFilename = filePathFilename(newPath)
  deps.onInternalDocumentWrite?.(newPath)
  deps.onPathRenamed?.(path, newPath)
  deps.replaceEntry?.(path, {
    path: newPath,
    filename: newFilename,
    title: newTitle,
  } as Partial<FileEntry> & { path: string })
  const newContent = await loadDocumentContent({ path: newPath })
  deps.setTabs((prev) =>
    prev.map((t) =>
      filePathsMatch(t.entry.path, path)
        ? {
            entry: {
              ...t.entry,
              path: newPath,
              filename: newFilename,
              title: newTitle,
            },
            content: newContent,
          }
        : t,
    ),
  )
  if (filePathsMatch(deps.activeTabPathRef.current, path)) deps.handleSwitchTab(newPath)
  await reloadTabsAfterRename({
    tabPaths: tabPathsExceptRenamed(deps.tabsRef.current, path, newPath),
    updateTabContent: deps.updateTabContent,
  })
}


async function renameAfterTitleChange({ path, newTitle, deps }: RenameAfterTitleChangeParams): Promise<void> {
  const oldTitle = deps.tabsRef.current.find((t) => filePathsMatch(t.entry.path, path))?.entry.title
  deps.onInternalDocumentWrite?.(path)
  const result = await performRename({
    path,
    newTitle,
    documentRootPath: deps.documentRootPath,
    oldTitle,
  })
  if (!filePathsMatch(result.new_path, path)) {
    await applyTitleRenamePathChange({
      path,
      newPath: result.new_path,
      newTitle,
      deps,
    })
  }
  await reloadDocumentRootAfterRename(deps.reloadDocumentRoot)
  deps.setToastMessage(renameToastMessage(result.updated_files, result.failed_updates ?? 0))
}


function shouldRenameOnTitleUpdate(key: string, value: FrontmatterValue): value is string {
  return isTitleKey(key) && typeof value === 'string' && value !== ''
}


function isTypeFieldKey(key: string): boolean {
  const normalized = key.trim().toLowerCase().replace(/\s+/g, '_')
  return normalized === 'type' || normalized === 'is_a'
}


export async function notifyFrontmatterPersisted(config: DocumentActionsConfig, key: string): Promise<void> {
  await config.onFrontmatterPersisted?.()
  if (!isTypeFieldKey(key)) return
  await config.onTypeStateChanged?.()
}


interface MaybeRenameAfterFrontmatterUpdateParams {
  path: string
  key: string
  value: FrontmatterValue
  deps: TitleRenameDeps
}


export async function flushBeforeDocumentMutation(
  path: string,
  flushBeforeMutation?: (path: string) => Promise<void>,
): Promise<boolean> {
  if (!flushBeforeMutation) return true

  try {
    await flushBeforeMutation(path)
    return true
  } catch {
    return false
  }
}


export function activePathGuardAllowsMutation(
  path: string,
  activeTabPathRef: MutableRefObject<string | null>,
  options?: FrontmatterOpOptions,
): boolean {
  const requiredPath = options?.requireActivePath
  if (!requiredPath) return true
  return filePathsMatch(path, requiredPath) && filePathsMatch(activeTabPathRef.current, requiredPath)
}


async function maybeRenameAfterFrontmatterUpdate({
  path,
  key,
  value,
  deps,
}: MaybeRenameAfterFrontmatterUpdateParams): Promise<void> {
  if (!shouldRenameOnTitleUpdate(key, value)) return
  try {
    await renameAfterTitleChange({ path, newTitle: value, deps })
  } catch (err) {
    console.error('Failed to rename document after title change:', err)
  }
}


interface UpdateFrontmatterAndMaybeRenameParams {
  config: DocumentActionsConfig
  deps: TitleRenameDeps
  key: string
  options?: FrontmatterOpOptions
  path: string
  runFrontmatterOp: RunFrontmatterOp
  value: FrontmatterValue
}


export type RunFrontmatterOp = (
  op: 'update' | 'delete',
  path: string,
  key: string,
  value?: FrontmatterValue,
  options?: FrontmatterOpOptions,
) => Promise<string | undefined>


export async function updateFrontmatterAndMaybeRename({
  config,
  deps,
  key,
  options,
  path,
  runFrontmatterOp,
  value,
}: UpdateFrontmatterAndMaybeRenameParams): Promise<boolean> {
  if (!activePathGuardAllowsMutation(path, deps.activeTabPathRef, options)) return false
  const canFlush = await flushBeforeDocumentMutation(path, config.flushBeforeDocumentMutation)
  if (!canFlush) return false
  if (!activePathGuardAllowsMutation(path, deps.activeTabPathRef, options)) return false

  config.onInternalDocumentWrite?.(path)
  const newContent = await runFrontmatterOp('update', path, key, value, options)
  if (!applyFrontmatterCallbacks({ config, path, newContent })) return false

  await maybeRenameAfterFrontmatterUpdate({ path, key, value, deps })
  await notifyFrontmatterPersisted(config, key)
  return true
}
