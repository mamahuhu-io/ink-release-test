import type { FileEntry } from '../../types'
import type { DateDisplayFormat } from '../../utils/dateDisplay'
import { resolvePropertyChipLabels } from '../document-item/propertyChipValues'

interface DocumentListSearchContext {
  allEntries: FileEntry[]
  typeEntryMap: Record<string, FileEntry>
  displayPropsOverride?: string[] | null
  dateDisplayFormat?: DateDisplayFormat
  fullTextResultPaths?: Set<string>
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase()
}

function searchableString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function resolveDisplayProps(
  entry: FileEntry,
  typeEntryMap: Record<string, FileEntry>,
  displayPropsOverride?: string[] | null,
): string[] {
  if (displayPropsOverride && displayPropsOverride.length > 0) return displayPropsOverride
  return typeEntryMap[entry.isA ?? '']?.listPropertiesDisplay ?? []
}

function resolveSearchableText(entry: FileEntry, context: DocumentListSearchContext): string[] {
  return [
    searchableString(entry.title),
    searchableString(entry.snippet),
    ...resolvePropertyChipLabels(
      entry,
      resolveDisplayProps(entry, context.typeEntryMap, context.displayPropsOverride),
      {
        allEntries: context.allEntries,
        typeEntryMap: context.typeEntryMap,
        dateDisplayFormat: context.dateDisplayFormat,
      },
    ),
  ]
}

export function matchesDocumentListQuery(
  entry: FileEntry,
  query: string,
  context: DocumentListSearchContext,
): boolean {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return true
  if (context.fullTextResultPaths?.has(entry.path)) return true
  return resolveSearchableText(entry, context).some((value) => value.toLowerCase().includes(normalizedQuery))
}

export function filterEntriesByDocumentListQuery(
  entries: FileEntry[],
  query: string,
  context: DocumentListSearchContext,
): FileEntry[] {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return entries
  return entries.filter((entry) => matchesDocumentListQuery(entry, normalizedQuery, context))
}
