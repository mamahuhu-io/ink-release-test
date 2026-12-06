import { useMemo } from 'react'
import type { FileEntry, DocumentNavigationSelection } from '../../types'

import { filterEntries } from '../../utils/documentListHelpers'

import type { DocumentListPropertiesScope } from './documentListPropertyScope'

function hasScalarListPropertyValue(value: string | null): boolean {
  return value !== null && value.trim() !== ''
}

function propertyKeys(properties: object | null | undefined): string[] {
  return Object.keys(properties ?? {})
}

function collectAvailableProperties(entries: FileEntry[]): string[] {
  const keys = new Set<string>()
  for (const entry of entries) {
    if (hasScalarListPropertyValue(entry.status)) keys.add('status')
    for (const key of propertyKeys(entry.properties)) keys.add(key)
    for (const key of propertyKeys(entry.relationships)) keys.add(key)
  }
  return [...keys].sort((a, b) => a.localeCompare(b))
}

function deriveDefaultDisplay(entries: FileEntry[], typeEntryMap: Record<string, FileEntry>): string[] {
  const types = new Map(Object.entries(typeEntryMap))
  const keys = entries.flatMap((entry) => types.get(entry.isA ?? '')?.listPropertiesDisplay ?? [])
  return [...new Set(keys)]
}

interface ScopedPropertyPickerState {
  availableProperties: string[]
  defaultDisplay: string[]
}

function useAllDocumentsPropertyPickerState(
  entries: FileEntry[],
  selection: DocumentNavigationSelection,
  isAllDocumentsView: boolean,
  typeEntryMap: Record<string, FileEntry>
): ScopedPropertyPickerState {
  const allDocumentsEntries = useMemo(
    () =>
      isAllDocumentsView
        ? [
            ...filterEntries(entries, selection, { subFilter: 'open' }),
            ...filterEntries(entries, selection, { subFilter: 'archived' }),
          ]
        : [],
    [entries, isAllDocumentsView, selection]
  )

  return {
    availableProperties: useMemo(() => collectAvailableProperties(allDocumentsEntries), [allDocumentsEntries]),
    defaultDisplay: useMemo(
      () => deriveDefaultDisplay(allDocumentsEntries, typeEntryMap),
      [allDocumentsEntries, typeEntryMap]
    ),
  }
}

export interface DocumentListPropertyPicker {
  scope: DocumentListPropertiesScope
  availableProperties: string[]
  currentDisplay: string[]
  onSave: (value: string[] | null) => void
  triggerTitle: string
}

interface BuildFilterPropertyPickerParams {
  scope: DocumentListPropertiesScope
  isActive: boolean
  availableProperties: string[]
  hasCustomProperties: boolean
  documentListProperties?: string[] | null
  defaultDisplay: string[]
  onSave?: (value: string[] | null) => void
  triggerTitle: string
}

function buildFilterPropertyPicker(options: BuildFilterPropertyPickerParams): DocumentListPropertyPicker | null {
  const {
    scope,
    isActive,
    availableProperties,
    hasCustomProperties,
    documentListProperties,
    defaultDisplay,
    onSave,
    triggerTitle,
  } = options
  if (!isActive || !onSave) return null

  return {
    scope,
    availableProperties,
    currentDisplay: hasCustomProperties ? (documentListProperties ?? []) : defaultDisplay,
    onSave,
    triggerTitle,
  }
}

function displayOverride(value: string[] | null | undefined): string[] | null {
  return value ?? null
}

interface UseListPropertyPickerParams {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  typeEntryMap: Record<string, FileEntry>
  allDocumentsDocumentListProperties?: string[] | null
  onUpdateAllDocumentsDocumentListProperties?: (value: string[] | null) => void
}

export function useListPropertyPicker(options: UseListPropertyPickerParams) {
  const {
    entries,
    selection,
    typeEntryMap,
    allDocumentsDocumentListProperties,
    onUpdateAllDocumentsDocumentListProperties,
  } = options
  const isAllDocumentsView = selection.kind === 'filter' && selection.filter === 'all'
  const state = useAllDocumentsPropertyPickerState(entries, selection, isAllDocumentsView, typeEntryMap)
  const hasCustomProperties = Boolean(allDocumentsDocumentListProperties?.length)
  const displayPropsOverride =
    isAllDocumentsView && hasCustomProperties ? displayOverride(allDocumentsDocumentListProperties) : null
  const propertyPicker = buildFilterPropertyPicker({
    scope: 'all',
    isActive: isAllDocumentsView,
    availableProperties: state.availableProperties,
    hasCustomProperties,
    documentListProperties: allDocumentsDocumentListProperties,
    defaultDisplay: state.defaultDisplay,
    onSave: onUpdateAllDocumentsDocumentListProperties,
    triggerTitle: 'Customize All Documents columns',
  })
  return { displayPropsOverride, propertyPicker }
}
