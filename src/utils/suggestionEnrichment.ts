import type { FileEntry } from '../types'
import { getTypeColor, getTypeLightColor } from './typeColors'
import { getTypeIcon } from './documentIcon'
import { deduplicateByPath, disambiguateTitles } from './wikilinkSuggestions'
import { bestSearchRank } from './fuzzyMatch'
import { filterSuggestionItems } from '@blocknote/core/extensions'
import type { WikilinkSuggestionItem } from '../components/WikilinkSuggestionMenu'
import { canonicalWikilinkTargetForEntry, relativePathStem } from './wikilink'
const MAX_RESULTS = 20

interface BaseSuggestionItem {
  title: string
  aliases: string[]
  group: string
  entryType?: string | null
  entryTitle: string
  path: string
  entry?: FileEntry
}

interface EnrichSuggestionOptions {
  showWorkspace?: boolean
}

interface SuggestionTypeMetadata {
  metadataType: string | undefined
  typeColor: string | undefined
  typeLightColor: string | undefined
  TypeIcon: ReturnType<typeof getTypeIcon> | undefined
}

export function hasMultipleSuggestionWorkspaces(items: { entry?: FileEntry }[]): boolean {
  return new Set(items.map((item) => item.entry?.workspace?.alias).filter(Boolean)).size > 1
}

/** Build the canonical wikilink target: document-root-relative path stem without a default alias. */
function buildTarget(item: BaseSuggestionItem, documentRootPath: string, sourceEntry?: FileEntry): string {
  if (item.entry) return canonicalWikilinkTargetForEntry(item.entry, documentRootPath, sourceEntry)
  return relativePathStem(item.path, documentRootPath)
}

function suggestionTypeMetadata(
  entryType: string | null | undefined,
  typeEntryMap: Record<string, FileEntry>,
): SuggestionTypeMetadata {
  const metadataType = entryType ?? undefined
  if (!metadataType) {
    return { metadataType, typeColor: undefined, typeLightColor: undefined, TypeIcon: undefined }
  }

  const typeEntry = Reflect.get(typeEntryMap, metadataType) as FileEntry | undefined
  return {
    metadataType,
    typeColor: getTypeColor(metadataType, typeEntry?.color),
    typeLightColor: getTypeLightColor(metadataType, typeEntry?.color),
    TypeIcon: getTypeIcon(metadataType, typeEntry?.icon),
  }
}

/** Add onItemClick to raw suggestion candidates.
 *  Always inserts the canonical document-root-relative path target so links are
 *  unambiguous and remain stable across renames. */
export function attachClickHandlers(
  candidates: BaseSuggestionItem[],
  insertWikilink: (target: string) => void,
  documentRootPath: string,
  sourceEntry?: FileEntry,
) {
  return candidates.map(item => ({
    ...item,
    onItemClick: () => insertWikilink(buildTarget(item, documentRootPath, sourceEntry)),
  }))
}

/** Filter, deduplicate, disambiguate, and enrich suggestion items with type metadata */
export function enrichSuggestionItems(
  items: (BaseSuggestionItem & { onItemClick: () => void })[],
  query: string,
  typeEntryMap: Record<string, FileEntry>,
  options: EnrichSuggestionOptions = {},
): WikilinkSuggestionItem[] {
  const filtered = filterSuggestionItems(items, query)
  filtered.sort((a, b) =>
    bestSearchRank(query, a.entryTitle, a.aliases) - bestSearchRank(query, b.entryTitle, b.aliases),
  )
  const sliced = filtered.slice(0, MAX_RESULTS)
  const final = disambiguateTitles(deduplicateByPath(sliced))
  const showWorkspace = options.showWorkspace ?? hasMultipleSuggestionWorkspaces(final)
  return final.map(({ entry, entryType, ...rest }) => {
    return {
      ...rest,
      ...suggestionTypeMetadata(entryType, typeEntryMap),
      workspace: showWorkspace ? entry?.workspace ?? null : null,
    }
  })
}
