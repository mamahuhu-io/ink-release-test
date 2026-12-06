import { translate, type AppLocale } from '../lib/i18n'
import {
  buildRenamedEntry, buildFilenameRenamedEntry, buildWorkspaceMovedEntry,
  workspaceMoveReplacementTarget, renameToastMessage, findRenameEntry,
  moveWorkspaceToastMessage, renameErrorMessage, moveDocumentErrorMessage,
} from './documentRenamePresentation'
export {
  buildRenamedEntry, buildFilenameRenamedEntry, buildWorkspaceMovedEntry,
  workspaceMoveReplacementTarget, renameToastMessage, needsRenameOnSave,
} from './documentRenamePresentation'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry, WorkspaceIdentity } from '../types'
import { slugify } from './useDocumentCreation'
import {
  normalizeDocumentRelativePath,
  filePathFilename,
  filePathsMatch,
} from '../utils/filePathIdentity'
import { documentRootPathForEntry } from '../utils/workspaces'

interface RenameResult {
  new_path: string
  updated_files: number
  failed_updates?: number
}

export { slugify }

interface RenameRequest {
  path: string
  newTitle: string
  documentRootPath: string
  oldTitle?: string
}

interface FilenameRenameRequest {
  path: string
  newFilenameStem: string
  documentRootPath: string
}

interface FolderMoveRequest {
  path: string
  folderPath: string
  documentRootPath: string
}

interface WorkspaceMoveRequest {
  path: string
  sourceDocumentRootPath: string
  destinationDocumentRootPath: string
  replacementTarget?: string
}

interface LoadDocumentContentRequest {
  path: string
}

interface ReloadTabsAfterRenameRequest {
  tabPaths: string[]
  updateTabContent: (path: string, content: string) => void
}

type RenameCommand = "rename_document" | "rename_document_filename" | "move_document_to_folder" | "move_document_to_root"
type DocumentCommandExtra = Record<string, unknown>

interface DocumentCommandRequest {
  command: RenameCommand
  mockExtra: DocumentCommandExtra
  path: string
  tauriExtra: DocumentCommandExtra
  documentRootPath: string
}

interface SingleValueDocumentCommand {
  command: RenameCommand
  mockKey: string
  tauriKey: string
}

const FILENAME_RENAME_COMMAND: SingleValueDocumentCommand = {
  command: "rename_document_filename",
  mockKey: 'new_filename_stem',
  tauriKey: 'newFilenameStem',
}

const FOLDER_MOVE_COMMAND: SingleValueDocumentCommand = {
  command: "move_document_to_folder",
  mockKey: 'folder_path',
  tauriKey: 'folderPath',
}


export async function performRename({ path, newTitle, documentRootPath, oldTitle }: RenameRequest): Promise<RenameResult> {
  const oldTitleArg = oldTitle ?? null
  return invokeDocumentCommand({
    command: "rename_document",
    path,
    documentRootPath,
    tauriExtra: { newTitle, oldTitle: oldTitleArg },
    mockExtra: { new_title: newTitle, old_title: oldTitleArg },
  })
}

function invokeRenameCommand(params: {
    command: RenameCommand
    tauriArgs: Record<string, unknown>
    mockArgs: Record<string, unknown>
}): Promise<RenameResult> {
  return isTauri()
    ? invoke<RenameResult>(params.command, params.tauriArgs)
    : mockInvoke<RenameResult>(params.command, params.mockArgs)
}

function invokeStructuredRenameCommand(params: {
  command: RenameCommand
  args: Record<string, unknown>
  mockArgs: Record<string, unknown>
}): Promise<RenameResult> {
  return invokeRenameCommand({
    command: params.command,
    tauriArgs: { args: params.args },
    mockArgs: params.mockArgs,
  })
}

function documentCommandArgs({
  mockExtra,
  path,
  style,
  tauriExtra,
  documentRootPath,
}: {
  mockExtra: DocumentCommandExtra
  path: string
  style: 'mock' | 'tauri'
  tauriExtra: DocumentCommandExtra
  documentRootPath: string
}) {
  return style === 'tauri'
    ? { documentRootPath, oldPath: path, ...tauriExtra }
    : { document_root_path: documentRootPath, old_path: path, ...mockExtra }
}

function invokeDocumentCommand(params: DocumentCommandRequest): Promise<RenameResult> {
  return invokeStructuredRenameCommand({
    command: params.command,
    args: documentCommandArgs({ ...params, style: 'tauri' }),
    mockArgs: documentCommandArgs({ ...params, style: 'mock' }),
  })
}

function performSingleValueDocumentCommand({
  descriptor,
  path,
  value,
  documentRootPath,
}: {
  descriptor: SingleValueDocumentCommand
  path: string
  value: string
  documentRootPath: string
}) {
  return invokeDocumentCommand({
    command: descriptor.command,
    path,
    documentRootPath,
    tauriExtra: { [descriptor.tauriKey]: value },
    mockExtra: { [descriptor.mockKey]: value },
  })
}

export async function performFilenameRename({
  path,
  newFilenameStem,
  documentRootPath,
}: FilenameRenameRequest): Promise<RenameResult> {
  return performSingleValueDocumentCommand({
    descriptor: FILENAME_RENAME_COMMAND,
    path,
    value: newFilenameStem,
    documentRootPath,
  })
}

export async function performMoveDocumentToFolder({
  path,
  folderPath,
  documentRootPath,
}: FolderMoveRequest): Promise<RenameResult> {
  return performSingleValueDocumentCommand({
    descriptor: FOLDER_MOVE_COMMAND,
    path,
    value: folderPath,
    documentRootPath,
  })
}

export async function performMoveDocumentToRoot({
  path,
  sourceDocumentRootPath,
  destinationDocumentRootPath,
  replacementTarget,
}: WorkspaceMoveRequest): Promise<RenameResult> {
  const tauriReplacementTarget = replacementTarget ?? null
  return invokeRenameCommand({
    command: "move_document_to_root",
    tauriArgs: {
      args: {
        sourceDocumentRootPath,
        destinationDocumentRootPath,
        oldPath: path,
        replacementTarget: tauriReplacementTarget,
      },
    },
    mockArgs: {
      source_document_root_path: sourceDocumentRootPath,
      destination_document_root_path: destinationDocumentRootPath,
      old_path: path,
      replacement_target: tauriReplacementTarget,
    },
  })
}

export async function loadDocumentContent({ path }: LoadDocumentContentRequest): Promise<string> {
  return isTauri() ? invoke<string>('read_document_source', { path }) : mockInvoke<string>('read_document_source', { path })
}

export async function reloadDocumentRootAfterRename(reloadDocumentRoot?: () => Promise<unknown>): Promise<void> {
  if (!reloadDocumentRoot) return
  try {
    await reloadDocumentRoot()
  } catch (err) {
    console.warn('Failed to reload document folder after rename:', err)
  }
}

async function reloadTabAfterRename(tabPath: string, updateTabContent: ReloadTabsAfterRenameRequest['updateTabContent']): Promise<void> {
  try {
    updateTabContent(tabPath, await loadDocumentContent({ path: tabPath }))
  } catch (error) {
    console.warn('Failed to reload an open document after rename:', error)
  }
}

/** Reload content for open tabs whose wikilinks may have changed after a rename. */
export function reloadTabsAfterRename({
  tabPaths,
  updateTabContent,
}: ReloadTabsAfterRenameRequest): Promise<void> {
  return tabPaths.reduce(
    (previous, tabPath) => previous.then(() => reloadTabAfterRename(tabPath, updateTabContent)),
    Promise.resolve(),
  )
}

interface Tab {
  entry: FileEntry
  content: string
}


function resolveRenameDocumentRootPath(entry: FileEntry | undefined, fallbackDocumentRootPath: string): string {
  return entry ? documentRootPathForEntry(entry, fallbackDocumentRootPath) : fallbackDocumentRootPath
}

export interface DocumentRenameConfig {
  locale?: AppLocale
  entries: FileEntry[]
  setToastMessage: (msg: string | null) => void
  reloadDocumentRoot?: () => Promise<unknown>
  onPathRenamed?: (oldPath: string, newPath: string) => void
}

interface RenameTabDeps {
  tabs: Tab[]
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  updateTabContent: (path: string, content: string) => void
}

interface ApplyRenameOptions {
  preserveEditor?: boolean
  successMessage?: (result: RenameResult) => string
}

function useRenameResultApplier(config: DocumentRenameConfig, tabDeps: RenameTabDeps) {
  const { entries, setToastMessage, reloadDocumentRoot, onPathRenamed, locale = 'en' } = config
  const { setTabs, activeTabPathRef, handleSwitchTab, updateTabContent } = tabDeps

  const tabsRef = useRef(tabDeps.tabs)
  useLayoutEffect(() => {
    tabsRef.current = tabDeps.tabs
  }, [tabDeps.tabs])

  const applyRenameResult = useCallback(
    async (
    oldPath: string,
    result: RenameResult,
    buildEntry: (entry: FileEntry | undefined, newPath: string) => FileEntry,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
    options?: ApplyRenameOptions,
  ) => {
    const currentTabs = tabsRef.current
    const entry = findRenameEntry(entries, currentTabs, oldPath)
    const newContent = await loadDocumentContent({ path: result.new_path })
    const newEntry = buildEntry(entry, result.new_path)
    const otherTabPaths = currentTabs
      .filter((tab) => !filePathsMatch(tab.entry.path, oldPath) && !filePathsMatch(tab.entry.path, result.new_path))
      .map((tab) => tab.entry.path)
    if (!filePathsMatch(oldPath, result.new_path)) {
      onPathRenamed?.(oldPath, result.new_path)
      if (options?.preserveEditor) window.dispatchEvent(new CustomEvent('ink:editor-document-renamed', {
        detail: { oldPath, newPath: result.new_path, content: newContent },
      }))
    }
      setTabs((prev) =>
        prev.map((tab) => (filePathsMatch(tab.entry.path, oldPath) ? { entry: newEntry, content: newContent } : tab)),
      )
    if (filePathsMatch(activeTabPathRef.current, oldPath)) handleSwitchTab(result.new_path)
    onEntryRenamed(oldPath, newEntry, newContent)
      await reloadTabsAfterRename({
        tabPaths: otherTabPaths,
        updateTabContent,
      })
    await reloadDocumentRootAfterRename(reloadDocumentRoot)
    const successMessage = options?.successMessage
      ? options.successMessage(result)
      : renameToastMessage(result.updated_files, result.failed_updates ?? 0, locale)
    setToastMessage(successMessage)
    return result
    },
    [
      entries,
      setTabs,
      activeTabPathRef,
      handleSwitchTab,
      updateTabContent,
      reloadDocumentRoot,
      setToastMessage,
      onPathRenamed,
      locale,
    ],
  )

  return {
    tabsRef,
    applyRenameResult,
  }
}

async function runRenameAction(options: {
  path: string
  perform: () => Promise<RenameResult>
  applyRenameResult: (
    oldPath: string,
    result: RenameResult,
    buildEntry: (entry: FileEntry | undefined, newPath: string) => FileEntry,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
    options?: ApplyRenameOptions,
  ) => Promise<RenameResult>
  buildEntry: (entry: FileEntry | undefined, newPath: string) => FileEntry
  onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void
  setToastMessage: (message: string | null) => void
  errorMessage: (err: unknown) => string
  logLabel: string
  successMessage?: (result: RenameResult) => string
  allowUnchangedResult?: boolean
  preserveEditor?: boolean
}): Promise<RenameResult | null> {
  const { path, perform, applyRenameResult, buildEntry, onEntryRenamed, setToastMessage, errorMessage, logLabel, successMessage, preserveEditor, allowUnchangedResult = false } = options
  try {
    const result = await perform()
    if (allowUnchangedResult && filePathsMatch(result.new_path, path)) return result
    await applyRenameResult(path, result, buildEntry, onEntryRenamed, {
      successMessage,
      preserveEditor,
    })
    return result
  } catch (err) {
    console.error(`${logLabel}:`, err)
    setToastMessage(errorMessage(err))
    return null
  }
}

type ApplyRenameResult = ReturnType<typeof useRenameResultApplier>['applyRenameResult']

function useWorkspaceMoveHandler({
  locale,
  applyRenameResult,
  entries,
  setToastMessage,
  tabsRef,
}: {
  locale: AppLocale
  applyRenameResult: ApplyRenameResult
  entries: FileEntry[]
  setToastMessage: (message: string | null) => void
  tabsRef: React.MutableRefObject<Tab[]>
}) {
  return useCallback(
    async (
    path: string,
    destinationWorkspace: WorkspaceIdentity,
    documentRootPath: string,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
  ) => {
    const entry = findRenameEntry(entries, tabsRef.current, path)
    if (!entry) {
      setToastMessage(translate(locale, 'document.move.missing'))
      return null
    }

    const sourceDocumentRootPath = resolveRenameDocumentRootPath(entry, documentRootPath)
    if (sourceDocumentRootPath === destinationWorkspace.path) {
      return { new_path: path, updated_files: 0, failed_updates: 0 }
    }

    return runRenameAction({
      path,
        perform: () =>
          performMoveDocumentToRoot({
        path,
        sourceDocumentRootPath,
        destinationDocumentRootPath: destinationWorkspace.path,
            replacementTarget: workspaceMoveReplacementTarget({
              entry,
              sourceDocumentRootPath,
              destinationWorkspace,
            }),
      }),
      applyRenameResult,
        buildEntry: (currentEntry, newPath) =>
          buildWorkspaceMovedEntry(currentEntry ?? entry, newPath, destinationWorkspace),
      onEntryRenamed,
      setToastMessage,
      errorMessage: (error) => moveDocumentErrorMessage(error, locale),
      logLabel: 'Failed to move document to root',
        successMessage: (result) =>
          moveWorkspaceToastMessage(destinationWorkspace.label, result.updated_files, result.failed_updates ?? 0, locale),
      allowUnchangedResult: true,
    })
    },
    [applyRenameResult, entries, setToastMessage, tabsRef, locale],
  )
}

interface LocalRenameHandlerContext {
  locale: AppLocale
  applyRenameResult: ReturnType<typeof useRenameResultApplier>['applyRenameResult']
  entries: FileEntry[]
  setToastMessage: DocumentRenameConfig['setToastMessage']
  tabsRef: ReturnType<typeof useRenameResultApplier>['tabsRef']
}

function useLocalRenameHandler(context: LocalRenameHandlerContext, mode: 'title' | 'filename') {
  const { applyRenameResult, entries, setToastMessage, tabsRef, locale } = context
  return useCallback(
    async (
      path: string,
      value: string,
      documentRootPath: string,
      onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
    ) => {
      const entry = findRenameEntry(entries, tabsRef.current, path)
      const renameDocumentRootPath = resolveRenameDocumentRootPath(entry, documentRootPath)
      const perform = mode === 'title'
        ? () => performRename({ path, newTitle: value, documentRootPath: renameDocumentRootPath, oldTitle: entry?.title })
        : () => performFilenameRename({ path, newFilenameStem: value, documentRootPath: renameDocumentRootPath })
      const buildEntry = mode === 'title'
        ? (currentEntry: FileEntry | undefined, newPath: string) => buildRenamedEntry(currentEntry ?? ({} as FileEntry), value, newPath)
        : (currentEntry: FileEntry | undefined, newPath: string) => buildFilenameRenamedEntry(currentEntry ?? ({} as FileEntry), newPath)
      await runRenameAction({
        path,
        perform,
        applyRenameResult,
        buildEntry,
        onEntryRenamed,
        setToastMessage,
        errorMessage: (error) => renameErrorMessage(error, locale),
        preserveEditor: mode === 'filename',
        logLabel: mode === 'title' ? 'Failed to rename document' : 'Failed to rename document filename',
      })
    },
    [applyRenameResult, entries, mode, setToastMessage, tabsRef, locale],
  )
}

export function useDocumentRename(config: DocumentRenameConfig, tabDeps: RenameTabDeps) {
  const { entries, setToastMessage, locale = 'en' } = config
  const { tabsRef, applyRenameResult } = useRenameResultApplier(config, tabDeps)
  const handlerContext = { applyRenameResult, entries, setToastMessage, tabsRef, locale }
  const handleRenameDocument = useLocalRenameHandler(handlerContext, 'title')
  const handleRenameFilename = useLocalRenameHandler(handlerContext, 'filename')

  const handleMoveDocumentToFolder = useCallback(
    async (
      path: string,
      folderPath: string,
      documentRootPath: string,
      onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
    ) => {
    const normalizedFolderPath = normalizeDocumentRelativePath(folderPath)
    const entry = findRenameEntry(entries, tabsRef.current, path)
    const moveDocumentRootPath = resolveRenameDocumentRootPath(entry, documentRootPath)
    const destinationLabel = filePathFilename(normalizedFolderPath || moveDocumentRootPath) || moveDocumentRootPath
    return runRenameAction({
      path,
        perform: () =>
          performMoveDocumentToFolder({
            path,
            folderPath: normalizedFolderPath,
            documentRootPath: moveDocumentRootPath,
          }),
      applyRenameResult,
      buildEntry: (currentEntry, newPath) => buildFilenameRenamedEntry(currentEntry ?? ({} as FileEntry), newPath),
      onEntryRenamed,
      setToastMessage,
      errorMessage: (error) => moveDocumentErrorMessage(error, locale),
      logLabel: 'Failed to move document to folder',
        successMessage: (result) =>
          moveWorkspaceToastMessage(destinationLabel, result.updated_files, result.failed_updates ?? 0, locale),
      allowUnchangedResult: true,
    })
    },
    [entries, tabsRef, applyRenameResult, setToastMessage, locale],
  )

  const handleMoveDocumentToRoot = useWorkspaceMoveHandler({
    locale,
    applyRenameResult,
    entries,
    setToastMessage,
    tabsRef,
  })

  return {
    handleRenameDocument,
    handleRenameFilename,
    handleMoveDocumentToFolder,
    handleMoveDocumentToRoot,
    tabsRef,
  }
}
