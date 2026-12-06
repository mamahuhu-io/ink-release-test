import type { FileEntry } from '../types'
import type { AppLocale } from '../lib/i18n'
import type { useEditorSaveWithLinks } from './useEditorSaveWithLinks'

export interface TabState {
  entry: FileEntry
  content: string
}

export interface AppSaveDeps {
  updateEntry: (path: string, patch: Partial<FileEntry>) => void
  setTabs: Parameters<typeof useEditorSaveWithLinks>[0]['setTabs']
  handleSwitchTab: (path: string) => void
  setToastMessage: (msg: string | null) => void
  loadModifiedFiles: () => void
  reloadViews?: () => Promise<void>
  trackUnsaved?: (path: string) => void
  clearUnsaved: (path: string) => void
  unsavedPaths: Set<string>
  tabs: TabState[]
  activeTabPath: string | null
  handleRenameDocument: (
    path: string,
    newTitle: string,
    documentRootPath: string,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
  ) => Promise<void>
  handleRenameFilename: (
    path: string,
    newFilenameStem: string,
    documentRootPath: string,
    onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void,
  ) => Promise<unknown>
  replaceEntry: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void
  resolvedPath: string
  writableDocumentRootPaths?: readonly string[]
  writableDocumentFiles?: readonly string[]
  onInternalDocumentWrite?: (path: string) => void
  locale?: AppLocale
}

