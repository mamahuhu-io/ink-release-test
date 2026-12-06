import { useState, useCallback, useEffect, useRef } from 'react'
import type { VirtuosoHandle } from 'react-virtuoso'
import type { FileEntry } from '../types'
import { logKeyboardNavigationTrace } from '../utils/documentOpenPerformance'
import {
  getItemIndex,
  resolveHighlightedPath,
  isListActive,
  isPanelActive,
  isEditableElement,
  isInteractiveElement,
  isNestedInteractiveTarget,
  resolveCurrentIndex,
  moveHighlightIndex,
  resolveHighlightedEntry,
  hasCommandLikeModifier,
  isToggleSearchShortcut,
  isModifiedOpenKey,
} from './documentListKeyboardRules'

interface DocumentListKeyboardOptions {
  items: FileEntry[]
  selectedDocumentPath: string | null
  onOpen: (entry: FileEntry) => void
  onModifiedOpen?: (entry: FileEntry) => void | Promise<void>
  onPrefetch?: (entry: FileEntry) => void
  searchVisible?: boolean
  toggleSearch?: () => void
  enabled: boolean
}

function useKeyboardItemRefs(items: FileEntry[], selectedDocumentPath: string | null) {
  const itemsRef = useRef(items)
  const selectedDocumentPathRef = useRef(selectedDocumentPath)

  useEffect(() => {
    itemsRef.current = items
    selectedDocumentPathRef.current = selectedDocumentPath
  }, [items, selectedDocumentPath])

  return { itemsRef, selectedDocumentPathRef }
}

function useHighlightedPath() {
  const [highlightedPathState, setHighlightedPath] = useState<string | null>(null)
  const highlightedPathRef = useRef<string | null>(null)

  const syncHighlightedPath = useCallback((nextPath: string | null) => {
    highlightedPathRef.current = nextPath
    setHighlightedPath(nextPath)
  }, [])

  return { highlightedPathRef, highlightedPathState, syncHighlightedPath }
}

function useSelectionSync(
  itemsRef: React.RefObject<FileEntry[]>,
  selectedDocumentPathRef: React.RefObject<string | null>,
  syncHighlightedPath: (nextPath: string | null) => void,
) {
  return useCallback(() => {
    syncHighlightedPath(resolveHighlightedPath(itemsRef.current, selectedDocumentPathRef.current))
  }, [itemsRef, selectedDocumentPathRef, syncHighlightedPath])
}

interface ScheduledOpenState {
  entry: FileEntry | null
  frameId: number | null
}

function cancelScheduledOpen(stateRef: React.RefObject<ScheduledOpenState>): void {
  const frameId = stateRef.current.frameId
  if (frameId !== null) cancelAnimationFrame(frameId)
  stateRef.current.entry = null
  stateRef.current.frameId = null
}

function flushScheduledOpen(
  stateRef: React.RefObject<ScheduledOpenState>,
  onOpen: (entry: FileEntry) => void,
  entry?: FileEntry,
): void {
  if (entry) stateRef.current.entry = entry
  const nextEntry = stateRef.current.entry
  if (!nextEntry) return

  if (stateRef.current.frameId !== null) cancelAnimationFrame(stateRef.current.frameId)
  stateRef.current.entry = null
  stateRef.current.frameId = null
  onOpen(nextEntry)
}

function scheduleOpenForNextFrame(
  stateRef: React.RefObject<ScheduledOpenState>,
  onOpen: (entry: FileEntry) => void,
  entry: FileEntry,
): void {
  stateRef.current.entry = entry
  if (stateRef.current.frameId !== null) return

  stateRef.current.frameId = requestAnimationFrame(() => {
    flushScheduledOpen(stateRef, onOpen)
  })
}

function useScheduledOpen(onOpen: (entry: FileEntry) => void, enabled: boolean) {
  const stateRef = useRef<ScheduledOpenState>({ entry: null, frameId: null })

  const scheduleOpen = useCallback(
    (entry: FileEntry) => {
    scheduleOpenForNextFrame(stateRef, onOpen, entry)
    },
    [onOpen],
  )

  const flushOpen = useCallback(
    (entry?: FileEntry) => {
    flushScheduledOpen(stateRef, onOpen, entry)
    },
    [onOpen],
  )

  const cancelOpen = useCallback(() => {
    cancelScheduledOpen(stateRef)
  }, [])

  useEffect(() => {
    if (enabled) return
    cancelOpen()
  }, [cancelOpen, enabled])

  useEffect(() => cancelOpen, [cancelOpen])

  return { cancelOpen, flushOpen, scheduleOpen }
}

function useMoveHighlight({
  items,
  selectedDocumentPath,
  highlightedPathRef,
  syncHighlightedPath,
  virtuosoRef,
  onPrefetch,
  scheduleOpen,
}: {
  items: FileEntry[]
  selectedDocumentPath: string | null
  highlightedPathRef: React.RefObject<string | null>
  syncHighlightedPath: (nextPath: string | null) => void
  virtuosoRef: React.RefObject<VirtuosoHandle | null>
  onPrefetch?: (entry: FileEntry) => void
  scheduleOpen: (entry: FileEntry) => void
}) {
  return useCallback(
    (direction: 1 | -1) => {
    const startedAt = performance.now()
    const currentIndex = resolveCurrentIndex(items, highlightedPathRef.current, selectedDocumentPath)
    const nextIndex = moveHighlightIndex(currentIndex, direction, items.length)
    const currentPath = highlightedPathRef.current ?? selectedDocumentPath
    const nextItem = items.at(nextIndex)
    if (!nextItem || nextItem.path === currentPath) return

    syncHighlightedPath(nextItem.path)
      virtuosoRef.current?.scrollIntoView({
        index: nextIndex,
        behavior: 'auto',
      })
    scheduleOpen(nextItem)
    onPrefetch?.(nextItem)
    logKeyboardNavigationTrace(direction === 1 ? 'down' : 'up', items.length, performance.now() - startedAt)
    },
    [highlightedPathRef, items, onPrefetch, scheduleOpen, selectedDocumentPath, syncHighlightedPath, virtuosoRef],
  )
}

function resolveEntryForActivation(
  items: FileEntry[],
  highlightedPathRef: React.RefObject<string | null>,
): FileEntry | undefined {
  return resolveHighlightedEntry(items, highlightedPathRef.current)
}

function handleModifiedOpenActivation(options: {
  event: Pick<KeyboardEvent, 'preventDefault'>
  items: FileEntry[]
  highlightedPathRef: React.RefObject<string | null>
  cancelOpen: () => void
  onModifiedOpen?: (entry: FileEntry) => void | Promise<void>
}): boolean {
  const { event, items, highlightedPathRef, cancelOpen, onModifiedOpen } = options

  const highlightedItem = resolveEntryForActivation(items, highlightedPathRef)
  if (!highlightedItem) return false

  event.preventDefault()
  cancelOpen()
  void onModifiedOpen?.(highlightedItem)
  return true
}

function handleArrowNavigation(
  event: Pick<KeyboardEvent, 'key' | 'preventDefault'>,
  moveHighlight: (direction: 1 | -1) => void,
): boolean {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveHighlight(1)
    return true
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveHighlight(-1)
    return true
  }

  return false
}

function handleHighlightedOpen(options: {
  event: Pick<KeyboardEvent, 'preventDefault'>
  items: FileEntry[]
  highlightedPathRef: React.RefObject<string | null>
  flushOpen: (entry?: FileEntry) => void
}): boolean {
  const { event, items, highlightedPathRef, flushOpen } = options

  const highlightedItem = resolveEntryForActivation(items, highlightedPathRef)
  if (!highlightedItem) return false

  event.preventDefault()
  flushOpen(highlightedItem)
  return true
}

function useProcessKeyDown(options: {
  enabled: boolean
  items: FileEntry[]
  highlightedPathRef: React.RefObject<string | null>
  moveHighlight: (direction: 1 | -1) => void
  flushOpen: (entry?: FileEntry) => void
  cancelOpen: () => void
  onModifiedOpen?: (entry: FileEntry) => void | Promise<void>
  onToggleSearchShortcut?: () => void
}) {
  const { enabled, items, highlightedPathRef, moveHighlight, flushOpen, cancelOpen, onModifiedOpen, onToggleSearchShortcut } = options
  return useCallback(
    (event: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'preventDefault'>) => {
    if (!enabled) return

    if (handleSearchShortcutEvent(event, onToggleSearchShortcut)) return
    if (items.length === 0) return
      if (
        handleModifiedOpenShortcutEvent({
      event,
      items,
      highlightedPathRef,
      cancelOpen,
      onModifiedOpen,
        })
      )
        return
    if (shouldIgnoreListKeyboardEvent(event)) return
    if (handleArrowNavigation(event, moveHighlight)) return

    handleEnterShortcutEvent(event, items, highlightedPathRef, flushOpen)
    },
    [
      cancelOpen,
      enabled,
      flushOpen,
      highlightedPathRef,
      items,
      moveHighlight,
      onModifiedOpen,
      onToggleSearchShortcut,
    ],
  )
}

function useFocusHandlers({
  containerRef,
  syncToCurrentSelection,
  syncHighlightedPath,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>
  syncToCurrentSelection: () => void
  syncHighlightedPath: (nextPath: string | null) => void
}) {
  const handleFocus = useCallback(() => {
    syncToCurrentSelection()
  }, [syncToCurrentSelection])

  const handleBlur = useCallback(() => {
    syncHighlightedPath(null)
  }, [syncHighlightedPath])

  const focusList = useCallback(() => {
    const container = containerRef.current
    if (!container) return

    container.focus()
    requestAnimationFrame(() => {
      if (isListActive(containerRef.current)) syncToCurrentSelection()
    })
  }, [containerRef, syncToCurrentSelection])

  return { focusList, handleBlur, handleFocus }
}

function usePanelFocusState(panelRef: React.RefObject<HTMLDivElement | null>) {
  const [isPanelActiveState, setIsPanelActiveState] = useState(false)

  const syncPanelState = useCallback(() => {
    setIsPanelActiveState(isPanelActive(panelRef.current))
  }, [panelRef])

  const handlePanelFocusCapture = useCallback(() => {
    setIsPanelActiveState(true)
  }, [])

  const handlePanelBlurCapture = useCallback(() => {
    requestAnimationFrame(syncPanelState)
  }, [syncPanelState])

  return {
    handlePanelBlurCapture,
    handlePanelFocusCapture,
    isPanelActive: isPanelActiveState,
  }
}

function useGlobalKeyboardHandling({
  enabled,
  panelRef,
  containerRef,
  processKeyDown,
}: {
  enabled: boolean
  panelRef: React.RefObject<HTMLDivElement | null>
  containerRef: React.RefObject<HTMLDivElement | null>
  processKeyDown: (event: KeyboardEvent) => void
}) {
  const shouldSkipGlobalKeyDown = useCallback(
    (activeElement: Element | null) => {
    if (isEditableElement(activeElement)) return true
    return Boolean(
        activeElement !== containerRef.current &&
          containerRef.current?.contains(activeElement) &&
          isInteractiveElement(activeElement),
      )
    },
    [containerRef],
    )

  useEffect(() => {
    if (!enabled) return
    const handleWindowKeyDown = createGlobalKeyDownHandler(panelRef, shouldSkipGlobalKeyDown, processKeyDown)

    window.addEventListener('keydown', handleWindowKeyDown)
    return () => window.removeEventListener('keydown', handleWindowKeyDown)
  }, [enabled, panelRef, processKeyDown, shouldSkipGlobalKeyDown])
}

function useSearchToggleShortcut({
  toggleSearch,
  searchVisible,
  focusList,
}: {
  toggleSearch?: () => void
  searchVisible: boolean
  focusList: () => void
}) {
  return useCallback(() => {
    if (!toggleSearch) return

    toggleSearch()
    if (!searchVisible) return

    requestAnimationFrame(() => {
      focusList()
    })
  }, [focusList, searchVisible, toggleSearch])
}

function useDirectKeyDownHandler(processKeyDown: (event: React.KeyboardEvent) => void) {
  return useCallback(
    (event: React.KeyboardEvent) => {
    if (isNestedInteractiveTarget(event.target, event.currentTarget)) return
    processKeyDown(event)
    },
    [processKeyDown],
  )
}

function resolveStableHighlightedPath(items: FileEntry[], highlightedPathState: string | null): string | null {
  return getItemIndex(items).entryByPath.has(highlightedPathState ?? '') ? highlightedPathState : null
}

function handleSearchShortcutEvent(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'preventDefault'>,
  onToggleSearchShortcut?: () => void,
): boolean {
  if (!isToggleSearchShortcut(event) || !onToggleSearchShortcut) return false
  event.preventDefault()
  onToggleSearchShortcut()
  return true
}

function handleModifiedOpenShortcutEvent(options: {
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'preventDefault'>
  items: FileEntry[]
  highlightedPathRef: React.RefObject<string | null>
  cancelOpen: () => void
  onModifiedOpen?: (entry: FileEntry) => void | Promise<void>
}): boolean {
  const { event, items, highlightedPathRef, cancelOpen, onModifiedOpen } = options

  if (!isModifiedOpenKey(event)) return false
  handleModifiedOpenActivation({
    event,
    items,
    highlightedPathRef,
    cancelOpen,
    onModifiedOpen,
  })
  return true
}

function shouldIgnoreListKeyboardEvent(event: Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
  return hasCommandLikeModifier(event) || event.altKey
}

function handleEnterShortcutEvent(
  event: Pick<KeyboardEvent, 'key' | 'preventDefault'>,
  items: FileEntry[],
  highlightedPathRef: React.RefObject<string | null>,
  flushOpen: (entry?: FileEntry) => void,
) {
  if (event.key !== 'Enter') return
  handleHighlightedOpen({
    event,
    items,
    highlightedPathRef,
    flushOpen,
  })
}

function createGlobalKeyDownHandler(
  panelRef: React.RefObject<HTMLDivElement | null>,
  shouldSkipGlobalKeyDown: (activeElement: Element | null) => boolean,
  processKeyDown: (event: KeyboardEvent) => void,
) {
  return (event: KeyboardEvent) => {
    if (event.defaultPrevented) return
    if (isToggleSearchShortcut(event) && isPanelActive(panelRef.current)) {
      processKeyDown(event)
      return
    }
    if (shouldSkipGlobalKeyDown(document.activeElement)) return
    processKeyDown(event)
  }
}

function useCancelScheduledOpenOnSelectionChange(selectedDocumentPath: string | null, cancelOpen: () => void): void {
  useEffect(() => {
    void selectedDocumentPath
    cancelOpen()
  }, [cancelOpen, selectedDocumentPath])
}

export function useDocumentListKeyboard(options: DocumentListKeyboardOptions) {
  const { items, selectedDocumentPath, onOpen, searchVisible = false, toggleSearch, enabled } = options
  const virtuosoRef = useRef<VirtuosoHandle>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const { itemsRef, selectedDocumentPathRef } = useKeyboardItemRefs(items, selectedDocumentPath)
  const { highlightedPathRef, highlightedPathState, syncHighlightedPath } = useHighlightedPath()
  const syncToCurrentSelection = useSelectionSync(itemsRef, selectedDocumentPathRef, syncHighlightedPath)
  const { cancelOpen, flushOpen, scheduleOpen } = useScheduledOpen(onOpen, enabled)
  const focus = useFocusHandlers({ containerRef, syncToCurrentSelection, syncHighlightedPath })
  const panelFocus = usePanelFocusState(panelRef)
  const handleToggleSearchShortcut = useSearchToggleShortcut({
    focusList: focus.focusList,
    searchVisible,
    toggleSearch,
  })
  const moveHighlight = useMoveHighlight({
    ...options,
    highlightedPathRef,
    syncHighlightedPath,
    virtuosoRef,
    scheduleOpen,
  })
  const processKeyDown = useProcessKeyDown({
    ...options,
    highlightedPathRef,
    moveHighlight,
    flushOpen,
    cancelOpen,
    onToggleSearchShortcut: handleToggleSearchShortcut,
  })
  const handleKeyDown = useDirectKeyDownHandler(processKeyDown)
  useGlobalKeyboardHandling({
    enabled,
    panelRef,
    containerRef,
    processKeyDown,
  })
  useCancelScheduledOpenOnSelectionChange(selectedDocumentPath, cancelOpen)

  const highlightedPath = resolveStableHighlightedPath(items, highlightedPathState)

  return {
    containerRef,
    ...focus,
    ...panelFocus,
    highlightedPath,
    handleKeyDown,
    panelRef,
    toggleSearchShortcut: handleToggleSearchShortcut,
    virtuosoRef,
  }
}
