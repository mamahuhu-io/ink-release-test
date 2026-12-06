import { useFilteredEntries } from './useFilteredEntries'
import { useState, useMemo, useCallback } from 'react'
import type { DocumentNavigationSelection, FileEntry } from '../../types'
import {
  type SortOption,
  type SortDirection,
  type SortConfig,
  extractSortableProperties,
  loadSortPreferences,
  saveSortPreferences,
} from '../../utils/documentListHelpers'

const DEFAULT_LIST_CONFIG: SortConfig = { option: 'modified', direction: 'desc' }

function deriveEffectiveSort(option: SortOption, properties: string[]): SortOption {
  if (!option.startsWith('property:')) return option
  return properties.includes(option.slice('property:'.length)) ? option : 'modified'
}

function includeConfiguredSortProperty(properties: string[], option: SortOption): string[] {
  if (!option.startsWith('property:')) return properties
  const name = option.slice('property:'.length)
  return !name || properties.includes(name) ? properties : [...properties, name].sort((a, b) => a.localeCompare(b))
}

export interface UseDocumentListSortParams {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  modifiedPathSet: Set<string>
  modifiedSuffixes: string[]
}

export function useDocumentListSort(options: UseDocumentListSortParams) {
  const [preferences, setPreferences] = useState<Record<string, SortConfig>>(loadSortPreferences)
  const config = preferences.__list__ ?? DEFAULT_LIST_CONFIG
  const handleSortChange = useCallback((_group: string, option: SortOption, direction: SortDirection) => {
    setPreferences((previous) => {
      const next = { ...previous, __list__: { option, direction } }
      saveSortPreferences(next)
      return next
    })
  }, [])
  const filtered = useFilteredEntries(options)
  const customProperties = useMemo(
    () => includeConfiguredSortProperty(extractSortableProperties(filtered), config.option),
    [filtered, config.option]
  )
  const listSort = useMemo(
    () => deriveEffectiveSort(config.option, customProperties),
    [config.option, customProperties]
  )
  return {
    listSort,
    listDirection: listSort === config.option ? config.direction : ('desc' as const),
    customProperties,
    handleSortChange,
  }
}
