import type { FileEntry } from '../types'
import { InlineWikilinkSuggestionList } from './InlineWikilinkParts'
import type { useInlineWikilinkSuggestionsState } from './useInlineWikilinkSuggestionsState'

interface InlineWikilinkSuggestionMenuProps {
  suggestions: ReturnType<typeof useInlineWikilinkSuggestionsState>['suggestions']
  selectedSuggestionIndex: number
  setSuggestionIndex: (index: number) => void
  selectSuggestion: (index: number) => void
  typeEntryMap: Record<string, FileEntry>
  suggestionListVariant: 'floating' | 'palette'
}

export function InlineWikilinkSuggestionMenu({
  suggestions,
  selectedSuggestionIndex,
  setSuggestionIndex,
  selectSuggestion,
  typeEntryMap,
  suggestionListVariant,
}: InlineWikilinkSuggestionMenuProps) {
  if (suggestions.length === 0) return null

  return (
    <InlineWikilinkSuggestionList
      suggestions={suggestions}
      selectedIndex={selectedSuggestionIndex}
      onHover={setSuggestionIndex}
      onSelect={selectSuggestion}
      typeEntryMap={typeEntryMap}
      variant={suggestionListVariant}
    />
  )
}
