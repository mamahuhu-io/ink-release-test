import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import type { FileEntry } from '../types'




import { useEditorMountState, useLatestRef } from './editorTabSwapLifecycle'
import type { EditorContentPathRef } from './editorContentSwapApply'
import { consumeRawModeTransition, flushBeforePathChange, flushBeforeRawMode } from './editorChangeDebounce'



import { cacheEditorState, resolveBlocksForTarget, type CachedTabState } from './editorBlockResolution'
import { invalidatePendingSwap } from './editorSwapToken'
import { useParsedBlockPreload } from './editorParsedBlockPreload'

import { useEditorContentPathSignal } from './useEditorContentPathSignal'
import { findActiveTab, readEditorScrollTop, signalEditorTabSwapped } from './editorTabSwapShared'
import { syncActivePathTransition } from './editorTabStableState'
import { handleStableActivePath } from './editorTabStableState'
import { scheduleTabSwap } from './editorTabSwapScheduling'
import { shouldClearDomSelectionForScheduledSwap } from './editorTabStableState'

import { useEditorChangeHandler } from './useEditorTabChange'


export { extractEditorBody, getH1TextFromBlocks, replaceTitleInFrontmatter } from './editorTabContent'

export { RICH_EDITOR_CHANGE_DEBOUNCE_MS } from './editorChangeDebounce'


export interface Tab {
  entry: FileEntry
  content: string
}


export type PendingLocalContent = { path: string; content: string }


export interface TabSwapState {
  cache: Map<string, CachedTabState>
  prevPath: string | null
  pathChanged: boolean
  activeTab: Tab | undefined
  previousTab: Tab | undefined
  rawModeJustEnded: boolean
}


interface UseEditorTabSwapOptions {
  tabs: Tab[]
  activeTabPath: string | null
  editor: ReturnType<typeof useCreateBlockNote>
  onContentChange?: (path: string, content: string) => void
  /** When true, the BlockNote editor is hidden (raw/CodeMirror mode active). */
  rawMode?: boolean
  documentRootPath?: string
}


interface RunTabSwapEffectOptions {
  tabs: Tab[]
  activeTabPath: string | null
  editor: ReturnType<typeof useCreateBlockNote>
  rawMode?: boolean
  tabCacheRef: MutableRefObject<Map<string, CachedTabState>>
  tabsRef: MutableRefObject<Tab[]>
  prevActivePathRef: MutableRefObject<string | null>
  editorMountedRef: MutableRefObject<boolean>
  pendingSwapRef: MutableRefObject<(() => void) | null>
  swapSeqRef: MutableRefObject<number>
  prevRawModeRef: MutableRefObject<boolean>
  rawSwapPendingRef: MutableRefObject<boolean>
  suppressChangeRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
  flushPendingEditorChange: () => boolean
  documentRootPath?: string
}


interface UseTabSwapEffectOptions extends Omit<RunTabSwapEffectOptions, 'documentRootPath'> {
  documentRootPathRef: MutableRefObject<string | undefined>
}


export interface StableActivePathOptions {
  pathChanged: boolean
  rawModeJustEnded: boolean
  activeTabPath: string | null
  activeTab: Tab | undefined
  cache: Map<string, CachedTabState>
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  rawSwapPendingRef: MutableRefObject<boolean>
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
}


type ParsedBlockPreloadEvent = { path: string; content: string }


function resolveTabSwapState(options: {
  tabs: Tab[]
  activeTabPath: string | null
  tabCacheRef: MutableRefObject<Map<string, CachedTabState>>
  prevActivePathRef: MutableRefObject<string | null>
  rawModeJustEnded: boolean
}): TabSwapState {
  const {
    tabs,
    activeTabPath,
    tabCacheRef,
    prevActivePathRef,
    rawModeJustEnded,
  } = options

  const prevPath = prevActivePathRef.current
  return {
    cache: tabCacheRef.current,
    prevPath,
    pathChanged: prevPath !== activeTabPath,
    activeTab: findActiveTab({ tabs, activeTabPath }),
    previousTab: findActiveTab({ tabs, activeTabPath: prevPath }),
    rawModeJustEnded,
  }
}


function shouldSkipScheduledTabSwap(options: {
  state: TabSwapState
  activeTabPath: string | null
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  prevActivePathRef: MutableRefObject<string | null>
  editorContentPathRef: EditorContentPathRef
  rawSwapPendingRef: MutableRefObject<boolean>
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
}) {
  const {
    state,
    activeTabPath,
    editor,
    editorMountedRef,
    prevActivePathRef,
    editorContentPathRef,
    rawSwapPendingRef,
    pendingLocalContentRef,
  } = options

  if (state.pathChanged) {
    pendingLocalContentRef.current = null
  }

  if (syncActivePathTransition({
    prevPath: state.prevPath,
    pathChanged: state.pathChanged,
    activeTabPath,
    activeTab: state.activeTab,
    previousTab: state.previousTab,
    cache: state.cache,
    editor,
    editorMountedRef,
    prevActivePathRef,
    editorContentPathRef,
  })) {
    return true
  }

  return handleStableActivePath({
    pathChanged: state.pathChanged,
    rawModeJustEnded: state.rawModeJustEnded,
    activeTabPath,
    activeTab: state.activeTab,
    cache: state.cache,
    editor,
    editorMountedRef,
    editorContentPathRef,
    rawSwapPendingRef,
    pendingLocalContentRef,
  })
}


function finishRawModeTransition(options: Pick<RunTabSwapEffectOptions, 'prevRawModeRef' | 'rawMode' | 'editorContentPathRef'>) {
  const rawModeJustEnded = consumeRawModeTransition(options.prevRawModeRef, options.rawMode)
  if (rawModeJustEnded) options.editorContentPathRef.current = null
  return rawModeJustEnded
}

function runTabSwapEffect(options: RunTabSwapEffectOptions) {
  const rawModeJustEnded = finishRawModeTransition(options)
  if (flushBeforeRawMode(options)) return
  const state = resolveTabSwapState({
    tabs: options.tabs,
    activeTabPath: options.activeTabPath,
    tabCacheRef: options.tabCacheRef,
    prevActivePathRef: options.prevActivePathRef,
    rawModeJustEnded,
  })
  if (state.pathChanged) invalidatePendingSwap(options)
  flushBeforePathChange({
    pathChanged: state.pathChanged,
    flushPendingEditorChange: options.flushPendingEditorChange,
  })
  if (!state.pathChanged && options.flushPendingEditorChange()) return

  if (shouldSkipScheduledTabSwap({
    state,
    activeTabPath: options.activeTabPath,
    editor: options.editor,
    editorMountedRef: options.editorMountedRef,
    prevActivePathRef: options.prevActivePathRef,
    editorContentPathRef: options.editorContentPathRef,
    rawSwapPendingRef: options.rawSwapPendingRef,
    pendingLocalContentRef: options.pendingLocalContentRef,
  })) {
    return
  }

  if (!options.activeTabPath || !state.activeTab) return

  scheduleTabSwap({
    editor: options.editor,
    cache: state.cache,
    targetPath: options.activeTabPath,
    activeTab: state.activeTab,
    clearDomSelection: shouldClearDomSelectionForScheduledSwap({
      activeTabPath: options.activeTabPath,
      state,
    }),
    pendingSwapRef: options.pendingSwapRef,
    swapSeqRef: options.swapSeqRef,
    tabsRef: options.tabsRef,
    prevActivePathRef: options.prevActivePathRef,
    rawSwapPendingRef: options.rawSwapPendingRef,
    suppressChangeRef: options.suppressChangeRef,
    editorContentPathRef: options.editorContentPathRef,
    documentRootPath: options.documentRootPath,
  })
}


function useTabSwapEffect(options: UseTabSwapEffectOptions) {
  const {
    tabs,
    activeTabPath,
    editor,
    rawMode,
    tabCacheRef,
    tabsRef,
    prevActivePathRef,
    editorMountedRef,
    pendingSwapRef,
    swapSeqRef,
    prevRawModeRef,
    rawSwapPendingRef,
    suppressChangeRef,
    editorContentPathRef,
    pendingLocalContentRef,
    documentRootPathRef,
    flushPendingEditorChange,
  } = options

  useEffect(() => {
    runTabSwapEffect({
      tabs,
      activeTabPath,
      editor,
      rawMode,
      tabCacheRef,
      tabsRef,
      editorMountedRef,
      prevActivePathRef,
      pendingSwapRef,
      swapSeqRef,
      prevRawModeRef,
      rawSwapPendingRef,
      suppressChangeRef,
      editorContentPathRef,
      pendingLocalContentRef,
      flushPendingEditorChange,
      documentRootPath: documentRootPathRef.current,
    })
  }, [
    activeTabPath,
    editor,
    editorMountedRef,
    pendingSwapRef,
    swapSeqRef,
    prevActivePathRef,
    prevRawModeRef,
    rawMode,
    rawSwapPendingRef,
    suppressChangeRef,
    editorContentPathRef,
    tabCacheRef,
    tabsRef,
    tabs,
    pendingLocalContentRef,
    documentRootPathRef,
    flushPendingEditorChange,
  ])
}


function useForegroundWorkTracker(
  activeTabPath: string | null,
  handleEditorChange: () => void,
) {
  const foregroundWorkAtRef = useRef(0)
  useEffect(() => {
    void activeTabPath
    foregroundWorkAtRef.current = Date.now()
  }, [activeTabPath])
  const handleForegroundEditorChange = useCallback(() => {
    foregroundWorkAtRef.current = Date.now()
    handleEditorChange()
  }, [handleEditorChange])
  return { foregroundWorkAtRef, handleForegroundEditorChange }
}


function usePrepareParsedBlocks(options: {
  editor: ReturnType<typeof useCreateBlockNote>
  tabCacheRef: MutableRefObject<Map<string, CachedTabState>>
  documentRootPathRef: MutableRefObject<string | undefined>
}) {
  const { editor, tabCacheRef, documentRootPathRef } = options
  return useCallback(async (event: ParsedBlockPreloadEvent) => {
    await resolveBlocksForTarget({
      editor,
      cache: tabCacheRef.current,
      targetPath: event.path,
      content: event.content,
      documentRootPath: documentRootPathRef.current,
    })
  }, [editor, tabCacheRef, documentRootPathRef])
}


/**
 * Manages the tab content-swap machinery for the BlockNote editor.
 *
 * Owns all refs and effects related to:
 * - Tracking editor mount state (editorMountedRef, pendingSwapRef)
 * - Swapping document content when the active tab changes (with caching)
 * - Cleaning up the block cache when tabs are closed
 * - Serializing editor blocks → markdown on change (suppressChangeRef)
 *
 * Returns the onChange callback for SingleEditorView and a flush hook for
 * save/navigation paths that need the latest rich-editor content immediately.
 */
function documentRenameDetail(event: Event): { oldPath: string; newPath: string; content: string } | null {
  const detail: unknown = event instanceof CustomEvent ? event.detail : null
  if (!detail || typeof detail !== 'object') return null
  const oldPath: unknown = Reflect.get(detail, 'oldPath')
  const newPath: unknown = Reflect.get(detail, 'newPath')
  const content: unknown = Reflect.get(detail, 'content')
  if (typeof oldPath !== 'string' || typeof newPath !== 'string' || typeof content !== 'string') return null
  return { oldPath, newPath, content }
}

export function useEditorTabSwap({ tabs, activeTabPath, editor, onContentChange, rawMode, documentRootPath }: UseEditorTabSwapOptions) {
  const tabCacheRef = useRef<Map<string, CachedTabState>>(new Map())
  const pendingLocalContentRef = useRef<PendingLocalContent | null>(null)
  const prevActivePathRef = useRef<string | null>(null)
  const activeTabPathLatestRef = useLatestRef(activeTabPath)
  const editorContentSignal = useEditorContentPathSignal()
  const editorContentPathRef = useRef<string | null>(null)
  const editorMountedRef = useRef(false)
  const pendingSwapRef = useRef<(() => void) | null>(null)
  const swapSeqRef = useRef(0)
  const prevRawModeRef = useRef(!!rawMode)
  const rawModeLatestRef = useLatestRef(!!rawMode)
  const rawSwapPendingRef = useRef(false)
  const suppressChangeRef = useRef(false)
  const onContentChangeRef = useLatestRef(onContentChange)
  const tabsRef = useLatestRef(tabs)
  const documentRootPathRef = useLatestRef(documentRootPath)
  const { handleEditorChange, flushPendingEditorChange } = useEditorChangeHandler({
    editor,
    tabsRef,
    onContentChangeRef,
    prevActivePathRef,
    editorContentPathRef,
    suppressChangeRef,
    tabCacheRef,
    pendingLocalContentRef,
    documentRootPathRef,
  })
  const { foregroundWorkAtRef, handleForegroundEditorChange } = useForegroundWorkTracker(activeTabPath, handleEditorChange)
  const prepareParsedBlocks = usePrepareParsedBlocks({ editor, tabCacheRef, documentRootPathRef })
  useEffect(() => {
    const handleDocumentRenamed = (event: Event) => {
      const detail = documentRenameDetail(event)
      if (!detail) return
      const { oldPath, newPath, content } = detail
      if (rawModeLatestRef.current || !editorMountedRef.current
        || activeTabPathLatestRef.current !== oldPath
        || editorContentPathRef.current !== oldPath) return
      invalidatePendingSwap({ pendingSwapRef, swapSeqRef })
      tabCacheRef.current.delete(oldPath)
      cacheEditorState(tabCacheRef.current, newPath, {
        blocks: editor.document,
        scrollTop: readEditorScrollTop(),
        sourceContent: content,
      })
      prevActivePathRef.current = newPath
      editorContentPathRef.current = newPath
      const pending = pendingLocalContentRef.current
      if (pending?.path === oldPath) pendingLocalContentRef.current = { ...pending, path: newPath }
      signalEditorTabSwapped(newPath)
    }
    window.addEventListener('ink:editor-document-renamed', handleDocumentRenamed)
    return () => { window.removeEventListener('ink:editor-document-renamed', handleDocumentRenamed); }
  }, [activeTabPathLatestRef, editor, rawModeLatestRef])
  useEditorMountState(editor, editorMountedRef, pendingSwapRef)
  useParsedBlockPreload({
    activeTabPathRef: activeTabPathLatestRef,
    editorMountedRef,
    foregroundWorkAtRef,
    prepareParsedBlocks,
    rawModeRef: rawModeLatestRef,
  })
  useTabSwapEffect({
    tabs,
    activeTabPath,
    editor,
    rawMode,
    tabCacheRef,
    tabsRef,
    prevActivePathRef,
    editorMountedRef,
    pendingSwapRef,
    swapSeqRef,
    prevRawModeRef,
    rawSwapPendingRef,
    suppressChangeRef,
    editorContentPathRef,
    pendingLocalContentRef,
    documentRootPathRef,
    flushPendingEditorChange,
  })

  return {
    editorContentPath: editorContentSignal.path,
    editorContentVersion: editorContentSignal.version,
    handleEditorChange: handleForegroundEditorChange,
    flushPendingEditorChange,
    editorMountedRef,
  }
}
