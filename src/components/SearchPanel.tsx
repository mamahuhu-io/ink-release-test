import { createElement, forwardRef, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from 'react'
import { useSearchKeyboard } from './searchPanelKeyboard'
import { cn } from '@/lib/utils'
import { Input } from './ui/input'
import { translate, type AppLocale } from '../lib/i18n'
import type { SearchResult, FileEntry } from '../types'
import { useUnifiedSearch } from '../hooks/useUnifiedSearch'
import { scrollSelectedHTMLChildIntoView } from '../utils/domScroll'
import { getTypeIcon } from '../utils/documentIcon'
interface SearchPanelProps {
  locale?: AppLocale
  open: boolean
  documentRootPath: string
  entries: FileEntry[]
  onSelectDocument: (entry: FileEntry) => void
  onClose: () => void
}

function searchDocumentRootPathsForEntries(entries: FileEntry[], fallbackDocumentRootPath: string): string | string[] {
  const paths = entries.map((entry) => entry.workspace?.path).filter((path): path is string => !!path)
  return paths.length > 0 ? [...new Set(paths)] : fallbackDocumentRootPath
}

function useSearchSelectionRefs(results: SearchResult[], selectedIndex: number) {
  const resultsRef = useRef(results)
  const selectedIndexRef = useRef(selectedIndex)

  useLayoutEffect(() => {
    resultsRef.current = results
    selectedIndexRef.current = selectedIndex
  }, [results, selectedIndex])

  return { resultsRef, selectedIndexRef }
}

function useSearchEntryData(entries: FileEntry[]) {
  const entryLookup = useMemo(() => {
    const map = new Map<string, FileEntry>()
    for (const e of entries) map.set(e.path, e)
    return map
  }, [entries])

  return { entryLookup }
}

function useSearchPanelController({ open, documentRootPath, entries, onSelectDocument, onClose }: SearchPanelProps) {
  const searchDocumentRootPaths = useMemo(() => searchDocumentRootPathsForEntries(entries, documentRootPath), [entries, documentRootPath])
  const { query, setQuery, results, selectedIndex, setSelectedIndex, loading, elapsedMs } = useUnifiedSearch(
    searchDocumentRootPaths,
    open,
  )

  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const { resultsRef, selectedIndexRef } = useSearchSelectionRefs(results, selectedIndex)

  useEffect(() => {
    scrollSelectedHTMLChildIntoView(listRef.current, selectedIndex)
  }, [selectedIndex])

  const handleSelect = useCallback(
    (result: SearchResult) => {
      const entry = entries.find((e) => e.path === result.path)
    if (entry) {
      onSelectDocument(entry)
      onClose()
    }
    },
    [entries, onSelectDocument, onClose],
  )

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50)
  }, [open])

  useSearchKeyboard({
    open,
    onClose,
    handleSelect,
    resultsRef,
    selectedIndexRef,
    setSelectedIndex,
  })
  const entryData = useSearchEntryData(entries)

  return {
    elapsedMs,
    handleSelect,
    inputRef,
    listRef,
    loading,
    query,
    results,
    selectedIndex,
    setQuery,
    setSelectedIndex,
    ...entryData,
  }
}

function useSearchDismissal(open: boolean, onClose: () => void) {
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const root = rootRef.current
    if (!root) return

    const handleRootClick = (event: MouseEvent) => {
      if (event.target === root) onClose()
    }

    root.addEventListener('click', handleRootClick)
    return () => root.removeEventListener('click', handleRootClick)
  }, [open, onClose])
  return rootRef
}

export function SearchPanel({ locale = 'en', open, documentRootPath, entries, onSelectDocument, onClose }: SearchPanelProps) {
  const rootRef = useSearchDismissal(open, onClose)
  const { inputRef, listRef, ...controller } = useSearchPanelController({
    open, documentRootPath, entries, onSelectDocument, onClose,
  })
  const { setSelectedIndex } = controller
      const handleResultHover = useCallback(
        (index: number, event: React.MouseEvent<HTMLDivElement>) => {
        if (shouldApplySearchResultHover(event)) setSelectedIndex(index)
        },
        [setSelectedIndex],
      )



      if (!open) return null

      return (
        <div ref={rootRef} className="fixed inset-0 z-[1000] flex justify-center bg-[var(--shadow-dialog)] pt-[15vh]">
          <button
            type="button"
            aria-label="Close search"
            className="absolute inset-0 z-0 cursor-default border-0 bg-transparent p-0"
            onClick={onClose}
          />
          <div className="relative z-10 flex w-[540px] max-w-[90vw] max-h-[480px] flex-col self-start overflow-hidden rounded-xl border border-[var(--border-dialog)] bg-popover shadow-[0_8px_32px_var(--shadow-dialog)]">
            <SearchInput placeholder={translate(locale, 'document.searchFiles')} ref={inputRef} query={controller.query} loading={controller.loading} onChange={controller.setQuery} />
            <SearchContent
              {...controller}
              locale={locale}
              listRef={listRef}
              onSelect={controller.handleSelect}
              onHover={handleResultHover}
            />
          </div>
        </div>
      )
    }

    interface SearchInputProps {
      placeholder: string
      query: string
      loading: boolean
      onChange: (value: string) => void
    }

    const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
      { query, loading, onChange, placeholder },
      ref,
    ) {
        return (
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <Input
              ref={ref}
              className="flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
              type="text"
              placeholder={placeholder}
              value={query}
            onChange={(e) => onChange(e.target.value)}
            />
            {loading && (
              <svg
                aria-hidden="true"
                className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                data-testid="search-spinner"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
          </div>
        )
    })

    interface SearchContentProps {
      locale: AppLocale
      query: string
      results: SearchResult[]
      selectedIndex: number
      loading: boolean
      elapsedMs: number | null
      entryLookup: Map<string, FileEntry>
      listRef: React.RefObject<HTMLDivElement | null>
      onSelect: (result: SearchResult) => void
      onHover: (index: number, event: React.MouseEvent<HTMLDivElement>) => void
    }

    interface SearchResultRowProps {
      result: SearchResult
      entry: FileEntry | undefined
      selected: boolean
      index: number
      onSelect: (result: SearchResult) => void
      onHover: (index: number, event: React.MouseEvent<HTMLDivElement>) => void
    }

    interface SearchResultPresentation {
      TypeIcon: ReturnType<typeof getTypeIcon>
      subtitle: string | null
      title: string
    }

    function documentSearchResultPresentation(result: SearchResult, entry: FileEntry | undefined): SearchResultPresentation {
      return {
        TypeIcon: getTypeIcon(null),
        title: entry?.filename ?? result.path.split('/').pop() ?? result.title,
        subtitle: result.path,
      }
    }

    function SearchResultRow(options: SearchResultRowProps) {
      const { result, entry, selected, index, onSelect, onHover } = options
      const presentation = documentSearchResultPresentation(result, entry)

      return (
        <div
          role="option"
          aria-selected={selected}
          tabIndex={-1}
          className={cn(
            'w-full cursor-pointer border-0 bg-transparent px-4 py-2.5 text-left transition-colors',
            selected ? 'bg-accent' : 'hover:bg-secondary',
          )}
          onClick={() => onSelect(result)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') onSelect(result)
          }}
          onMouseMove={(event) => onHover(index, event)}
        >
          <div className="flex items-center gap-2">
            {createElement(presentation.TypeIcon, {
              width: 14,
              height: 14,
              className: 'shrink-0',
              style: { color: 'var(--muted-foreground)' },
            })}
            <SearchResultTitle title={presentation.title} />
          </div>
          <SearchResultSubtitle subtitle={presentation.subtitle} />
          {result.snippet && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{result.snippet}</p>}
        </div>
      )
    }

    function SearchResultTitle({ title }: { title: string }) {
      return (
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
          {title}
        </span>
      )
    }

    function SearchResultSubtitle({ subtitle }: { subtitle: string | null }) {
      return subtitle ? <p className="mt-0.5 pl-[22px] text-[11px] text-muted-foreground">{subtitle}</p> : null
    }

    function SearchIdleMessage({ locale }: { locale: AppLocale }) {
      return (
        <div className="px-4 py-8 text-center">
          <p className="text-[13px] text-muted-foreground">{translate(locale, 'document.search.idle')}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/60">Enter to open · Esc to close</p>
        </div>
      )
    }

    function SearchLoadingMessage() {
      return <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">Searching...</div>
    }

    function SearchNoResultsMessage() {
      return (
        <div className="px-4 py-8 text-center">
          <p className="text-[13px] text-muted-foreground">No results found</p>
        </div>
      )
    }

    function SearchResultsHeader({ count, elapsedMs }: { count: number; elapsedMs: number | null }) {
      return (
        <div className="border-b border-border/50 px-4 py-1.5">
          <span className="text-[11px] text-muted-foreground">
            {count} result{count !== 1 ? 's' : ''}
            {elapsedMs !== null ? ` · ${elapsedMs}ms` : ''}
          </span>
        </div>
      )
    }

    function SearchContent(options: SearchContentProps) {
      const {
        locale,
        query,
        results,
        selectedIndex,
        loading,
        elapsedMs,
        entryLookup,
        listRef,
        onSelect,
        onHover,
  } = options
  const hasQuery = query.trim().length > 0
  const hasResults = results.length > 0
  return (
    <div className="flex-1 overflow-y-auto">
      {!hasQuery && <SearchIdleMessage locale={locale} />}
      {hasQuery && !hasResults && loading && <SearchLoadingMessage />}
      {hasQuery && !hasResults && !loading && <SearchNoResultsMessage />}
      {hasResults && (
        <>
          <SearchResultsHeader count={results.length} elapsedMs={elapsedMs} />
          <div ref={listRef} role="listbox" aria-label="Search results">
            {results.map((result, i) => (
              <SearchResultRow
                key={result.path}
                result={result}
                entry={entryLookup.get(result.path)}
                selected={i === selectedIndex}
                index={i}
                  onSelect={onSelect}
                onHover={onHover}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function shouldApplySearchResultHover(event: React.MouseEvent<HTMLDivElement>): boolean {
  return event.movementX !== 0 || event.movementY !== 0
}
