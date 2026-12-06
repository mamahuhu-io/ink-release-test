import { useMemo } from 'react'
import type { FileEntry } from '../types'
import {
  buildContextSnapshot,
  collectLinkedEntries,
  type DocumentListItem,
} from '../utils/ai-context'
import { extractInlineWikilinkReferences } from './inlineWikilinkText'

interface UseAiPanelContextSnapshotArgs {
  activeEntry?: FileEntry | null
  activeDocumentContent?: string | null
  entries?: FileEntry[]
  input: string
  openTabs?: FileEntry[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
}

export function useAiPanelContextSnapshot({
  activeEntry,
  activeDocumentContent,
  entries,
  input,
  openTabs,
  documentList,
  documentListFilter,
}: UseAiPanelContextSnapshotArgs) {
  const linkedEntries = useMemo(() => {
    if (!activeEntry || !entries) return []
    return collectLinkedEntries(activeEntry, entries)
  }, [activeEntry, entries])

  const draftReferences = useMemo(
    () => extractInlineWikilinkReferences(input, entries ?? []),
    [entries, input],
  )

  const contextPrompt = useMemo(() => {
    if (!activeEntry || !entries) return undefined
    return buildContextSnapshot({
      activeEntry,
      activeDocumentContent: activeDocumentContent ?? undefined,
      openTabs,
      documentList,
      documentListFilter,
      entries,
      references: draftReferences.length > 0 ? draftReferences : undefined,
    })
  }, [activeEntry, activeDocumentContent, draftReferences, entries, documentList, documentListFilter, openTabs])

  return { linkedEntries, contextPrompt }
}
