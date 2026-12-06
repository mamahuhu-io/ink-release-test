import { useFilteredEntries } from './useFilteredEntries'
import { useState, useMemo, useCallback, useEffect } from 'react'
import type { FileEntry, DocumentNavigationSelection, ModifiedFile, DocumentStatus } from '../../types'

import { type SortOption, type SortDirection, getSortComparator } from '../../utils/documentListHelpers'
import { buildTypeEntryMap } from '../../utils/typeColors'
import { filterByQuery, createDocumentStatusResolver, isDeletedDocumentEntry } from './documentListUtils'

import type { AllDocumentsFileVisibility } from '../../utils/allDocumentsFileVisibility'

// --- useTypeEntryMap ---

export function useTypeEntryMap(entries: FileEntry[]) {
  return useMemo(() => buildTypeEntryMap(entries), [entries])
}

// --- useFilteredEntries ---

// --- useDocumentListData ---

interface DocumentListDataParams {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  query: string
  listSort: SortOption
  listDirection: SortDirection
  modifiedPathSet: Set<string>
  modifiedSuffixes: string[]
  modifiedFiles?: ModifiedFile[]
  allDocumentsFileVisibility?: AllDocumentsFileVisibility
}

export function useDocumentListData(options: DocumentListDataParams) {
  const { query, listSort, listDirection } = options
  const filteredEntries = useFilteredEntries(options)
  const searched = useMemo(() => {
    const sorted = [...filteredEntries].sort(getSortComparator(listSort, listDirection))
    return filterByQuery(sorted, query)
  }, [filteredEntries, listSort, listDirection, query])
  return { searched }
}

// --- useDocumentListSearch ---

export function useDocumentListSearch() {
  const [search, setSearch] = useState('')
  const [searchVisible, setSearchVisible] = useState(false)
  const query = search.trim().toLowerCase()

  const toggleSearch = useCallback(() => {
    setSearchVisible((v) => {
      if (v) setSearch('')
      return !v
    })
  }, [])

  return { search, setSearch, query, searchVisible, toggleSearch }
}

// --- useDocumentListSort ---

export function useModifiedFilesState(
  modifiedFiles: ModifiedFile[] | undefined,
  getDocumentStatus: ((path: string) => DocumentStatus) | undefined
) {
  const modifiedPathSet = useMemo(() => new Set((modifiedFiles ?? []).map((f) => f.path)), [modifiedFiles])
  const modifiedSuffixes = useMemo(() => (modifiedFiles ?? []).map((f) => `/${f.relativePath}`), [modifiedFiles])
  const resolvedGetDocumentStatus = useMemo<(path: string) => DocumentStatus>(
    () => createDocumentStatusResolver(getDocumentStatus, modifiedFiles, modifiedPathSet),
    [getDocumentStatus, modifiedFiles, modifiedPathSet]
  )
  return { modifiedPathSet, modifiedSuffixes, resolvedGetDocumentStatus }
}

// --- useChangeStatusResolver ---

function buildChangeStatusMap(isChangesView: boolean, modifiedFiles?: ModifiedFile[]) {
  if (!isChangesView || !modifiedFiles) return undefined

  const map = new Map<string, ModifiedFile['status']>()
  for (const file of modifiedFiles) {
    map.set(file.path, file.status)
    map.set(`/${file.relativePath}`, file.status)
  }

  return map
}

function resolveChangeStatus(path: string, changeStatusMap?: Map<string, ModifiedFile['status']>) {
  if (!changeStatusMap) return undefined

  const direct = changeStatusMap.get(path)
  if (direct) return direct

  const filename = path.split('/').slice(-1)[0]
  for (const [key, status] of changeStatusMap) {
    if (path.endsWith(key) || key.endsWith(filename)) return status
  }

  return undefined
}

export function useChangeStatusResolver(isChangesView: boolean, modifiedFiles?: ModifiedFile[]) {
  const changeStatusMap = useMemo(
    () => buildChangeStatusMap(isChangesView, modifiedFiles),
    [isChangesView, modifiedFiles]
  )

  return useCallback((path: string) => resolveChangeStatus(path, changeStatusMap), [changeStatusMap])
}

interface VisibleDocumentsSyncParams {
  visibleDocumentsRef?: React.MutableRefObject<FileEntry[]>
  searched: FileEntry[]
}

export function useVisibleDocumentsSync({ visibleDocumentsRef, searched }: VisibleDocumentsSyncParams) {
  useEffect(() => {
    if (visibleDocumentsRef) visibleDocumentsRef.current = searched.filter((entry) => !isDeletedDocumentEntry(entry))
  }, [visibleDocumentsRef, searched])
}

// --- useListPropertyPicker ---

export { useDocumentListSort, type UseDocumentListSortParams } from './useDocumentListSort'
export { useListPropertyPicker, type DocumentListPropertyPicker } from './useListPropertyPicker'
export { useDocumentListInteractions } from './useDocumentListInteractions'

export { useFilteredEntries } from './useFilteredEntries'
