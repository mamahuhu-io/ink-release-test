import type { FileEntry } from '../types'
import { documentRootForPath } from './documentPaths'

/** A directory refresh does not determine whether an independently opened file exists. */
export function documentEditorEntries(
  indexed: FileEntry[],
  tabs: readonly { entry: FileEntry }[],
  files: readonly string[],
  roots: readonly string[],
): FileEntry[] {
  const known = new Set(indexed.map(entry => entry.path))
  const granted = new Set(files)
  const external = tabs.map(tab => tab.entry).filter(entry =>
    !known.has(entry.path) && granted.has(entry.path) && !documentRootForPath(entry.path, roots),
  )
  return external.length ? [...indexed, ...external] : indexed
}
