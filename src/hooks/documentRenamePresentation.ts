import { slugifyDocumentStem as slugify } from '../utils/documentSlug'
import { translate, type AppLocale } from '../lib/i18n'
import type { FileEntry, WorkspaceIdentity } from '../types'
import { filePathFilename, documentRelativePathLabel, findByFilePath, filePathsMatch } from '../utils/filePathIdentity'
import { filenameStemToTitle } from '../utils/documentTitle'
import { relativePathStem } from '../utils/wikilink'

export function buildRenamedEntry(entry: FileEntry, newTitle: string, newPath: string): FileEntry {
  const filename = filePathFilename(newPath)
  return { ...entry, path: newPath, filename, title: newTitle }
}

export function buildFilenameRenamedEntry(entry: FileEntry, newPath: string): FileEntry {
  const filename = filePathFilename(newPath)
  const oldFallbackTitle = filenameStemToTitle(entry.filename)
  const title = !entry.hasH1 && entry.title === oldFallbackTitle ? filenameStemToTitle(filename) : entry.title
  return { ...entry, path: newPath, filename, title }
}

export function buildWorkspaceMovedEntry(entry: FileEntry, newPath: string, workspace: WorkspaceIdentity): FileEntry {
  return {
    ...buildFilenameRenamedEntry(entry, newPath),
    workspace,
  }
}

export function workspaceMoveReplacementTarget({
  entry,
  sourceDocumentRootPath,
  destinationWorkspace,
}: {
  entry: FileEntry
  sourceDocumentRootPath: string
  destinationWorkspace: WorkspaceIdentity
}): string {
  const localTarget = relativePathStem(entry.path, sourceDocumentRootPath)
  const sourceAlias = entry.workspace?.alias
  return destinationWorkspace.alias && destinationWorkspace.alias !== sourceAlias
    ? `${destinationWorkspace.alias}/${localTarget}`
    : localTarget
}

export function renameToastMessage(updatedFiles: number, failedUpdates = 0, locale: AppLocale = 'en'): string {
  const values = { count: updatedFiles, failed: failedUpdates }
  if (failedUpdates > 0) {
    return translate(locale, updatedFiles > 0 ? 'document.rewrite.partial' : 'document.rename.manual', values)
  }
  return translate(locale, updatedFiles > 0 ? 'document.rewrite.updated' : 'document.rename.success', values)
}

function localizedMoveToast(folder: string, updatedFiles: number, failedUpdates: number, locale: AppLocale): string {
  const values = { folder, count: updatedFiles, failed: failedUpdates }
  if (failedUpdates > 0) {
    return translate(locale, updatedFiles > 0 ? 'document.move.partial' : 'document.move.manual', values)
  }
  return translate(locale, updatedFiles > 0 ? 'document.move.updated' : 'document.move.success', values)
}

export function moveToastMessage(folderPath: string, updatedFiles: number, failedUpdates = 0, locale: AppLocale = 'en'): string {
  return localizedMoveToast(documentRelativePathLabel(folderPath), updatedFiles, failedUpdates, locale)
}

export function moveWorkspaceToastMessage(workspaceLabel: string, updatedFiles: number, failedUpdates = 0, locale: AppLocale = 'en'): string {
  return localizedMoveToast(workspaceLabel, updatedFiles, failedUpdates, locale)
}

function backendErrorText(err: unknown): string {
  return typeof err === 'string' ? err.trim() : err instanceof Error ? err.message.trim() : ''
}

function knownFilenameError(message: string, locale: AppLocale): string | null {
  if (message === 'A file with that name already exists') {
    return translate(locale, 'document.rename.exists')
  }
  return message === 'Invalid filename' ? translate(locale, 'document.rename.invalid') : null
}

export function renameErrorMessage(err: unknown, locale: AppLocale = 'en'): string {
  return knownFilenameError(backendErrorText(err), locale) ?? translate(locale, 'document.rename.failed')
}

export function moveDocumentErrorMessage(err: unknown, locale: AppLocale = 'en'): string {
  const message = backendErrorText(err)
  return knownFilenameError(message, locale) ?? (message || translate(locale, 'document.move.failed'))
}

/** Check if a document's filename doesn't match the slug of its current title. */
export function needsRenameOnSave(title: string, filename: string): boolean {
  if (!filename.toLowerCase().endsWith('.md')) return false
  return `${slugify(title)}.md` !== filename
}

export function findRenameEntry(entries: FileEntry[], tabs: ReadonlyArray<{ entry: FileEntry }>, path: string): FileEntry | undefined {
  return findByFilePath(entries, path) ?? tabs.find((tab) => filePathsMatch(tab.entry.path, path))?.entry
}
