import type { Tab } from '../hooks/useTabManagement'
import { filePathsMatch } from './filePathIdentity'

interface RefreshOptions {
  paths: readonly string[]
  getTabs: () => readonly Tab[]
  hasUnsavedChanges: (path: string) => boolean
  load: (tab: Tab) => Promise<Tab>
  apply: (before: Tab, after: Tab) => void
}

async function refreshPath(path: string, options: RefreshOptions): Promise<void> {
  const before = options.getTabs().find(tab => filePathsMatch(tab.entry.path, path))
  if (!before || options.hasUnsavedChanges(path)) return
  const after = await options.load(before)
  const current = options.getTabs().find(tab => filePathsMatch(tab.entry.path, path))
  if (!current || current.content !== before.content || options.hasUnsavedChanges(path)) return
  options.apply(before, after)
}

/** Exact open documents refresh independently of the directory index. */
export function refreshIndividualDocuments(options: RefreshOptions): Promise<void> {
  return Promise.all([...new Set(options.paths)].map(path => refreshPath(path, options)))
    .then(() => undefined)
}
