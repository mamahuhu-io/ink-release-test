import type { FileEntry } from '../types'
import { normalizeFilePathForIdentity } from '../utils/filePathIdentity'
import type { Tab } from './useTabManagement'

/** Restore tab positions without reading or replacing any existing buffer. */
export function restoredDocumentTabs(entries: FileEntry[], current: Tab[]): Tab[] {
  const existing = new Map(current.map(tab => [normalizeFilePathForIdentity(tab.entry.path), tab]))
  const restored = new Map<string, Tab>()
  for (const entry of entries) {
    const key = normalizeFilePathForIdentity(entry.path)
    restored.set(key, existing.get(key) ?? { entry, content: '', pendingContent: true })
  }
  for (const [key, tab] of existing) restored.set(key, tab)
  return [...restored.values()]
}
