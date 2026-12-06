import type { DocumentListProps } from './useDocumentListModel'
import { useEffect, useMemo, useCallback } from 'react'
import type { FileEntry, DocumentNavigationSelection, ModifiedFile } from '../../types'
import type { AllDocumentsFileVisibility } from '../../utils/allDocumentsFileVisibility'
import { prefetchDocumentContent } from '../../hooks/useTabManagement'
import type { MultiSelectState } from '../../hooks/useMultiSelect'
import { isDeletedDocumentEntry } from './documentListUtils'
import { useDocumentListFullTextSearch } from './documentListFullTextSearch'
import { filterEntriesByDocumentListQuery } from './documentListSearch'
import { useDocumentListSearchState } from './useDocumentListSearchState'
import {
  useListPropertyPicker,
  useDocumentListData,
  useDocumentListSort,
  useTypeEntryMap,
  useVisibleDocumentsSync,
} from './documentListHooks'
import { useDateDisplayFormat } from '../../hooks/useAppPreferences'

const LIKELY_NEXT_PRELOAD_LIMIT = 6
const ADJACENT_PRELOAD_RADIUS = 3
const LIKELY_NEXT_PRELOAD_START_DELAY_MS = 350
const LIKELY_NEXT_PRELOAD_STEP_DELAY_MS = 180

function likelyNextPreloadEntries(entries: FileEntry[], selectedDocumentPath: string | null): FileEntry[] {
  if (entries.length === 0) return []
  const selectedIndex = selectedDocumentPath ? entries.findIndex((entry) => entry.path === selectedDocumentPath) : -1
  const start = selectedIndex >= 0 ? Math.max(0, selectedIndex - ADJACENT_PRELOAD_RADIUS) : 0
  const end =
    selectedIndex >= 0
      ? Math.min(entries.length, selectedIndex + ADJACENT_PRELOAD_RADIUS + 1)
      : Math.min(entries.length, LIKELY_NEXT_PRELOAD_LIMIT)
  return entries
    .slice(start, end)
    .map((entry, offset) => ({ entry, index: start + offset }))
    .sort((left, right) => {
      if (selectedIndex < 0) return 0
      return Math.abs(left.index - selectedIndex) - Math.abs(right.index - selectedIndex)
    })
    .map(({ entry }) => entry)
    .filter(
      (entry) => entry.path !== selectedDocumentPath && !isDeletedDocumentEntry(entry) && entry.fileKind !== 'binary'
    )
    .slice(0, LIKELY_NEXT_PRELOAD_LIMIT)
}

export function useLikelyNextPreload(entries: FileEntry[], selectedDocumentPath: string | null) {
  useEffect(() => {
    const candidates = likelyNextPreloadEntries(entries, selectedDocumentPath)
    if (candidates.length === 0) return

    let stepTimer: number | null = null
    let candidateIndex = 0
    const startTimer = window.setTimeout(() => {
      const preloadNext = () => {
        const entry = candidates.at(candidateIndex)
        if (!entry) return
        const parsedBlockPreload = candidateIndex === 0
        candidateIndex += 1
        prefetchDocumentContent(entry, { parsedBlockPreload })
        stepTimer = window.setTimeout(preloadNext, LIKELY_NEXT_PRELOAD_STEP_DELAY_MS)
      }
      preloadNext()
    }, LIKELY_NEXT_PRELOAD_START_DELAY_MS)

    return () => {
      window.clearTimeout(startTimer)
      if (stepTimer !== null) window.clearTimeout(stepTimer)
    }
  }, [entries, selectedDocumentPath])
}

export function useBulkActions(
  multiSelect: MultiSelectState,
  onBulkDeletePermanently: DocumentListProps['onBulkDeletePermanently']
) {
  const handleBulkDeletePermanently = useCallback(() => {
    const paths = [...multiSelect.selectedPaths]
    multiSelect.clear()
    onBulkDeletePermanently?.(paths)
  }, [multiSelect, onBulkDeletePermanently])
  return { handleBulkDeletePermanently }
}

interface UseDocumentListContentParams {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  modifiedFiles?: ModifiedFile[]
  modifiedSuffixes: string[]
  modifiedPathSet: Set<string>
  selectedDocumentPath: string | null
  allDocumentsDocumentListProperties?: string[] | null
  onUpdateAllDocumentsDocumentListProperties?: (value: string[] | null) => void
  visibleDocumentsRef?: React.MutableRefObject<FileEntry[]>
  allDocumentsFileVisibility?: AllDocumentsFileVisibility
}

function useFilteredDocumentListSearch({
  entries,
  sortedEntries,
  query,
  typeEntryMap,
  displayPropsOverride,
  dateDisplayFormat,
}: {
  entries: FileEntry[]
  sortedEntries: FileEntry[]
  query: string
  typeEntryMap: Record<string, FileEntry>
  displayPropsOverride?: string[] | null
  dateDisplayFormat: ReturnType<typeof useDateDisplayFormat>
}) {
  const fullTextSearch = useDocumentListFullTextSearch(entries, query)
  const searchContext = useMemo(
    () => ({
      allEntries: entries,
      typeEntryMap,
      displayPropsOverride,
      dateDisplayFormat,
      fullTextResultPaths: fullTextSearch.resultPaths,
    }),
    [dateDisplayFormat, displayPropsOverride, entries, fullTextSearch.resultPaths, typeEntryMap]
  )
  const searched = useMemo(
    () => filterEntriesByDocumentListQuery(sortedEntries, query, searchContext),
    [query, searchContext, sortedEntries]
  )

  return {
    isFullTextSearching: fullTextSearch.loading,
    searched,
  }
}

interface DocumentListResultsOptions {
  options: UseDocumentListContentParams
  sort: ReturnType<typeof useDocumentListSort>
  query: string
  typeEntryMap: Record<string, FileEntry>
  displayPropsOverride?: string[] | null
  dateDisplayFormat: ReturnType<typeof useDateDisplayFormat>
}

function useDocumentListResults(input: DocumentListResultsOptions) {
  const { options, sort, query, typeEntryMap, displayPropsOverride, dateDisplayFormat } = input
  const { searched: sortedEntries } = useDocumentListData({
    ...options,
    query: '',
    listSort: sort.listSort,
    listDirection: sort.listDirection,
  })
  const { isFullTextSearching, searched } = useFilteredDocumentListSearch({
    entries: options.entries,
    sortedEntries,
    query,
    typeEntryMap,
    displayPropsOverride,
    dateDisplayFormat,
  })
  useVisibleDocumentsSync({ visibleDocumentsRef: options.visibleDocumentsRef, searched })
  useLikelyNextPreload(searched, options.selectedDocumentPath)
  return { isFullTextSearching, searched }
}

export function useDocumentListContent(options: UseDocumentListContentParams) {
  const dateDisplayFormat = useDateDisplayFormat()
  const sort = useDocumentListSort(options)
  const search = useDocumentListSearchState()
  const typeEntryMap = useTypeEntryMap(options.entries)
  const picker = useListPropertyPicker({ ...options, typeEntryMap })
  const { isFullTextSearching, ...results } = useDocumentListResults({
    options,
    sort,
    query: search.query,
    typeEntryMap,
    displayPropsOverride: picker.displayPropsOverride,
    dateDisplayFormat,
  })
  return {
    ...sort,
    ...picker,
    ...results,
    typeEntryMap,
    isSearching: search.isSearching || isFullTextSearching,
    query: search.query,
    search: search.search,
    searchInputRef: search.searchInputRef,
    searchVisible: search.searchVisible,
    closeSearch: search.closeSearch,
    setSearch: search.setSearch,
    toggleSearch: search.toggleSearch,
  }
}
