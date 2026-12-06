import type { FileEntry } from '../../types'
import { documentDisplaysAsSheet } from '../../utils/documentFormat'
import { isHtmlFileEntry } from '../../utils/filePreview'

export interface EditorContentTab {
  entry: FileEntry
  content: string
}

interface EditorContentStateInput {
  activeTab: EditorContentTab | null
  entries: FileEntry[]
  rawMode: boolean
}

interface VisibilityState {
  effectiveRawMode: boolean
  isDeletedPreview: boolean
  isHtmlPreview: boolean
  isNonMarkdownText: boolean
  isSheet: boolean
  showEditor: boolean
}

const entryLookupCache = new WeakMap<FileEntry[], Map<string, FileEntry>>()

function getEntryLookup(entries: FileEntry[]): Map<string, FileEntry> {
  const cached = entryLookupCache.get(entries)
  if (cached) return cached

  const lookup = new Map<string, FileEntry>()
  for (const entry of entries) {
    lookup.set(entry.path, entry)
  }

  entryLookupCache.set(entries, lookup)
  return lookup
}

export interface EditorContentState {
  isDeletedPreview: boolean
  isHtmlPreview: boolean
  isNonMarkdownText: boolean
  isSheet: boolean
  effectiveRawMode: boolean
  showEditor: boolean
  path: string
  wordCount: number
}

function findFreshEntry(activeTab: EditorContentTab | null, entries: FileEntry[]): FileEntry | undefined {
  if (!activeTab) return undefined
  return getEntryLookup(entries).get(activeTab.entry.path)
}

function resolveIsSheet(activeTab: EditorContentTab | null, freshEntry: FileEntry | undefined): boolean {
  if (!activeTab) return false
  return documentDisplaysAsSheet({
    content: activeTab.content,
    display: freshEntry?.display ?? activeTab.entry.display,
    fileKind: activeTab.entry.fileKind,
  })
}

function deriveVisibilityState(input: {
  activeTab: EditorContentTab | null
  freshEntry: FileEntry | undefined
  rawMode: boolean
}): VisibilityState {
  const {
    activeTab,
    freshEntry,
    rawMode,
  } = input
  const isDeletedPreview = !!activeTab && !freshEntry
  const isSheet = resolveIsSheet(activeTab, freshEntry)
  const isHtmlPreview = !!activeTab && isHtmlFileEntry(activeTab.entry)
  const isNonMarkdownText = activeTab?.entry.fileKind === 'text' && !isSheet && !isHtmlPreview
  const effectiveRawMode = rawMode || isNonMarkdownText

  return {
    isDeletedPreview,
    isHtmlPreview,
    isNonMarkdownText,
    isSheet,
    effectiveRawMode,
    showEditor: !effectiveRawMode,
  }
}

function resolveWordCount(activeTab: EditorContentTab | null, freshEntry: FileEntry | undefined): number {
  if (freshEntry) return freshEntry.wordCount
  return activeTab?.entry.wordCount ?? 0
}

export function deriveEditorContentState(input: EditorContentStateInput): EditorContentState {
  const { activeTab, entries, rawMode } = input
  const freshEntry = findFreshEntry(activeTab, entries)
  const visibilityState = deriveVisibilityState({
    activeTab,
    freshEntry,
    rawMode,
  })

  return {
    ...visibilityState,
    path: activeTab?.entry.path ?? '',
    wordCount: resolveWordCount(activeTab, freshEntry),
  }
}
