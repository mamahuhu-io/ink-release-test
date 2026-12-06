import type { FileEntry } from '../types'
import { filePathsMatch } from './filePathIdentity'

function serializedEntry(entry: FileEntry): string {
  return JSON.stringify(entry)
}

export function shouldReplaceSyncedTabEntry(currentEntry: FileEntry, nextEntry: FileEntry): boolean {
  if (currentEntry === nextEntry) return false
  if (!filePathsMatch(currentEntry.path, nextEntry.path)) return true
  return serializedEntry(currentEntry) !== serializedEntry(nextEntry)
}
