import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EditorFindAdapter, EditorFindBarProps } from './editorFindAdapter'
import { translate, type AppLocale } from '../lib/i18n'
import type { RawEditorFindController, RawEditorFindRequest } from './rawEditorFindTypes'
import { clampEditorFindIndex, nextEditorFindIndex, type EditorFindMatch, type EditorFindOptions } from '../utils/editorFind'

function matchStatusText(locale: AppLocale, error: string | null, activeIndex: number, matchCount: number): string {
  if (error === 'Invalid regex') return translate(locale, 'editor.find.invalidRegex')
  if (error) return translate(locale, 'editor.find.regexMustMatchText')
  if (matchCount === 0) return translate(locale, 'editor.find.noMatches')
  return translate(locale, 'editor.find.matchCount', {
    current: clampEditorFindIndex(activeIndex, matchCount) + 1,
    total: matchCount,
  })
}

function useRequestFocus({
  inputRef,
  onReplaceOpenChange,
  open,
  path,
  request,
  sourceMode,
}: {
  sourceMode?: boolean
  inputRef: React.RefObject<HTMLInputElement | null>
  onReplaceOpenChange: (open: boolean) => void
  open: boolean
  path: string
  request?: RawEditorFindRequest | null
}) {
  useEffect(() => {
    if (!open || !request || request.path !== path) return
    if (request.replace && sourceMode) onReplaceOpenChange(true)

    const frameId = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frameId)
  }, [inputRef, onReplaceOpenChange, open, path, request, sourceMode])
}

function closeRawEditorFind(onClose: () => void, adapter: EditorFindAdapter): void {
  onClose()
  requestAnimationFrame(() => adapter.focus())
}

function handleRawEditorFindKeyDown(
  event: React.KeyboardEvent<HTMLInputElement>,
  close: () => void,
  moveMatch: (direction: 1 | -1) => void,
): void {
  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Enter') return

  event.preventDefault()
  moveMatch(event.shiftKey ? -1 : 1)
}

function useRequestedEditorFindMatchSelection(
  selection: { activeMatch?: EditorFindMatch; open: boolean; requestId: number; adapter: EditorFindAdapter },
): void {
  const { activeMatch, open, requestId, adapter } = selection
  const handledRequestRef = useRef<number | null>(null)

  useEffect(() => {
    if (!open) {
      handledRequestRef.current = null
      return
    }
    if (handledRequestRef.current === requestId) return

    handledRequestRef.current = requestId
    if (activeMatch) adapter.select(activeMatch)
  }, [activeMatch, open, requestId, adapter])
}

function useEditorFindNavigation(
  matchCount: number,
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>,
  requestSelection: () => void,
): { moveMatch: (direction: 1 | -1) => void; moveNext: () => void; movePrevious: () => void } {
  const moveMatch = useCallback((direction: 1 | -1) => {
    setActiveIndex((current) => nextEditorFindIndex(current, matchCount, direction))
    requestSelection()
  }, [matchCount, requestSelection, setActiveIndex])
  const movePrevious = useCallback(() => moveMatch(-1), [moveMatch])
  const moveNext = useCallback(() => moveMatch(1), [moveMatch])
  return { moveMatch, moveNext, movePrevious }
}

function useEditorFindOptionToggle(
  setOption: React.Dispatch<React.SetStateAction<boolean>>,
  requestSelection: () => void,
): () => void {
  return useCallback(() => {
    setOption((value) => !value)
    requestSelection()
  }, [requestSelection, setOption])
}

function useEditorFindState({
  activeIndex,
  adapter,
  locale,
  options,
  query,
}: {
  activeIndex: number
  adapter: EditorFindAdapter
  locale: AppLocale
  options: EditorFindOptions
  query: string
}) {
  const result = useMemo(() => adapter.find(query, options), [adapter, options, query])
  const currentIndex = clampEditorFindIndex(activeIndex, result.matches.length)
  return {
    activeMatch: result.matches.at(currentIndex),
    hasMatches: result.matches.length > 0 && !result.error,
    matches: result.matches,
    status: matchStatusText(locale, result.error, currentIndex, result.matches.length),
  }
}

export function useEditorFindController(
  functionOptions: Omit<EditorFindBarProps, 'replaceOpen'>,
): RawEditorFindController {
  const { adapter, locale = 'en', onClose, onReplaceOpenChange, open, path, request } = functionOptions
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(request?.session?.read().query ?? '')
  const [replacement, setReplacement] = useState('')
  const [regex, setRegex] = useState(request?.session?.read().regex ?? false)
  const [caseSensitive, setCaseSensitive] = useState(request?.session?.read().caseSensitive ?? false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectionRequestId, setSelectionRequestId] = useState(0)
  const options = useMemo<EditorFindOptions>(() => ({ caseSensitive, regex }), [caseSensitive, regex])
  const { activeMatch, hasMatches, matches, status } = useEditorFindState({ activeIndex, adapter, locale, options, query: open ? query : '' })

  useRequestFocus({ inputRef, onReplaceOpenChange, open, path, request, sourceMode: functionOptions.sourceMode })

  useEffect(() => {
    adapter.highlight(open ? matches : [], clampEditorFindIndex(activeIndex, matches.length))
  }, [adapter, open, matches, activeIndex])
  useEffect(() => () => adapter.highlight([], 0), [adapter])
  useEffect(() => {
    if (request?.session) request.session.update({ query, regex, caseSensitive })
  }, [request, query, regex, caseSensitive])
  useRequestedEditorFindMatchSelection({ activeMatch, open, requestId: selectionRequestId, adapter })

  const requestSelection = useCallback(() => setSelectionRequestId((current) => current + 1), [])
  const { moveMatch, moveNext, movePrevious } = useEditorFindNavigation(matches.length, setActiveIndex, requestSelection)
  const handleFindChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value)
    setActiveIndex(0)
    requestSelection()
  }, [requestSelection])

  const close = useCallback(() => {
    if (request?.session) request.session.update({ open: false })
    closeRawEditorFind(onClose, adapter)
  }, [onClose, adapter, request])

  const handleFindKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      handleRawEditorFindKeyDown(event, close, moveMatch)
    },
    [close, moveMatch],
  )

  const replaceCurrent = useCallback(() => {
    if (activeMatch) adapter.replace([activeMatch], query, replacement, options, false)
  }, [activeMatch, adapter, options, query, replacement])
  const replaceAll = useCallback(() => {
    if (!matches.length) return
    adapter.replace(matches, query, replacement, options, true)
    setActiveIndex(0)
  }, [adapter, matches, options, query, replacement])
  const toggleCaseSensitive = useEditorFindOptionToggle(setCaseSensitive, requestSelection)
  const toggleRegex = useEditorFindOptionToggle(setRegex, requestSelection)

  return {
    caseSensitive,
    close,
    findInputRef: inputRef,
    handleFindChange,
    handleFindKeyDown,
    hasMatches,
    moveNext,
    movePrevious,
    query,
    regex,
    replaceAll,
    replaceCurrent,
    replacement,
    setReplacement,
    status,
    toggleCaseSensitive,
    toggleRegex,
  }
}
