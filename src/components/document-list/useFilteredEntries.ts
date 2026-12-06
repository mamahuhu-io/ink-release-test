import { useMemo } from 'react'
import type { DocumentNavigationSelection, FileEntry, ModifiedFile } from '../../types'
import { filterEntries } from '../../utils/documentListHelpers'
import type { AllDocumentsFileVisibility } from '../../utils/allDocumentsFileVisibility'
import { buildChangesEntries, isModifiedEntry } from './documentListUtils'

interface FilteredEntriesParams {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  modifiedPathSet: Set<string>
  modifiedSuffixes: string[]
  modifiedFiles?: ModifiedFile[]
  allDocumentsFileVisibility?: AllDocumentsFileVisibility
}

export function useFilteredEntries(options: FilteredEntriesParams) {
  const { entries, selection, modifiedPathSet, modifiedSuffixes, modifiedFiles, allDocumentsFileVisibility } = options
  return useMemo(() => {
    if (selection.kind === 'filter' && selection.filter === 'changes') {
      return modifiedFiles
        ? buildChangesEntries(entries, modifiedFiles)
        : entries.filter((entry) => isModifiedEntry(entry.path, modifiedPathSet, modifiedSuffixes))
    }
    return filterEntries(entries, selection, { allDocumentsFileVisibility })
  }, [allDocumentsFileVisibility, entries, modifiedFiles, modifiedPathSet, modifiedSuffixes, selection])
}
