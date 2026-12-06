import { useEffect, useMemo } from 'react'
import type { DocumentNavigationSelection, FileEntry } from '../types'
import type { Tab } from './useTabManagement'
import type { DocumentListItem } from '../utils/ai-context'
import { filterEntries } from '../utils/documentListHelpers'
import type { AllDocumentsFileVisibility } from '../utils/allDocumentsFileVisibility'
import { publishAiWorkspaceWindowSharedContext } from '../lib/aiWorkspaceWindowSharedContext'
import type { AiWorkspaceWindowContext } from '../utils/openAiWorkspaceWindow'

interface UseAiWorkspacePublishedContextParams {
  enabled?: boolean
  activeTab: Tab | null
  allDocumentsFileVisibility: AllDocumentsFileVisibility
  context: AiWorkspaceWindowContext
  effectiveSelection: DocumentNavigationSelection
  entries: FileEntry[]
  tabs: Tab[]
}

type DocumentListFilter = {
  query: string
  type: string | null
}

function documentListItemsFromEntries(entries: FileEntry[]): DocumentListItem[] {
  return entries.map((entry) => ({
    path: entry.path,
    title: entry.title,
    type: entry.isA ?? 'Note',
  }))
}

function usePublishedDocumentList({
  enabled = true,
  allDocumentsFileVisibility,
  effectiveSelection,
  entries,
}: Pick<
  UseAiWorkspacePublishedContextParams,
  'enabled' | 'allDocumentsFileVisibility' | 'effectiveSelection' | 'entries'
>): DocumentListItem[] {
  return useMemo<DocumentListItem[]>(() => {
    if (!enabled) return []
    const filtered = filterEntries(entries, effectiveSelection, {
      allDocumentsFileVisibility,
    })
    return documentListItemsFromEntries(filtered)
  }, [enabled, allDocumentsFileVisibility, effectiveSelection, entries])
}

export function useAiWorkspacePublishedContext(options: UseAiWorkspacePublishedContextParams) {
  const { enabled = true, activeTab, allDocumentsFileVisibility, context, effectiveSelection, entries, tabs } = options

  const documentList = usePublishedDocumentList({
    enabled,
    allDocumentsFileVisibility,
    effectiveSelection,
    entries,
  })

  const documentListFilter = useMemo<DocumentListFilter>(() => ({ type: null, query: '' }), [])

  useEffect(() => {
    if (!enabled) return
    publishAiWorkspaceWindowSharedContext({
      ...context,
      activeEntry: activeTab?.entry ?? null,
      activeDocumentContent: activeTab?.content ?? null,
      entries,
      openTabs: tabs.map((tab) => tab.entry),
      documentList,
      documentListFilter,
    })
  }, [enabled, activeTab?.content, activeTab?.entry, context, entries, documentList, documentListFilter, tabs])

  return {
    documentList,
    documentListFilter,
  }
}
