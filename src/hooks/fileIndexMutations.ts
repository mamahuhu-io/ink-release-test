import type { FileEntry } from '../types'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

export type FileEntryReplacement = Partial<FileEntry> & { path: string }

export function removeEntryByPath(entries: FileEntry[], path: string): FileEntry[] {
  return removeEntriesByPath(entries, [path])
}

export function removeEntriesByPath(entries: FileEntry[], paths: string[]): FileEntry[] {
  if (paths.length === 0) return entries

  const pathSet = new Set(paths)
  const nextEntries = entries.filter((entry) => !pathSet.has(entry.path))
  return nextEntries.length === entries.length ? entries : nextEntries
}

export function replaceEntryByPath(
  entries: FileEntry[],
  oldPath: string,
  patch: FileEntryReplacement,
): FileEntry[] {
  const entryIndex = entries.findIndex((entry) => entry.path === oldPath)
  if (entryIndex < 0) return entries

  return entries.map((entry, index) => index === entryIndex
    ? normalizeFileEntry({ ...entry, ...patch }, '', index)
    : entry)
}
