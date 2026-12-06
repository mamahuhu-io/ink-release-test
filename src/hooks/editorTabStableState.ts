import type { MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'



import { logEditorStabilityCheckTrace } from '../utils/editorPerformanceTrace'


import type { EditorContentPathRef } from './editorContentSwapApply'




import { cacheEditorState, startsWithEmptyHeading, type CachedTabState } from './editorBlockResolution'




import type { Tab } from './useEditorTabSwap'
import { readEditorScrollTop } from './editorTabSwapShared'
import { now } from './editorTabSwapShared'
import { trySerializeEditorBody } from './editorTabSwapShared'
import { normalizeTabBody } from './editorTabSwapShared'
import type { PendingLocalContent } from './useEditorTabSwap'
import type { StableActivePathOptions } from './useEditorTabSwap'
import type { TabSwapState } from './useEditorTabSwap'
import { isUntitledRenameTransition } from './editorTabSwapShared'
import { requestNextFrame } from './editorTabSwapScheduling'
import { signalEditorTabSwapped } from './editorTabSwapShared'



function cachePreviousTabOnPathChange(options: {
  prevPath: string | null
  previousTab: Tab | undefined
  pathChanged: boolean
  editorMountedRef: MutableRefObject<boolean>
  cache: Map<string, CachedTabState>
  editor: ReturnType<typeof useCreateBlockNote>
  editorContentPathRef: EditorContentPathRef
}) {
  const { prevPath, previousTab, pathChanged, editorMountedRef, cache, editor, editorContentPathRef } = options
  if (!prevPath || !previousTab || !pathChanged || !editorMountedRef.current) return
  if (editorContentPathRef.current !== prevPath) return
  cacheEditorState(cache, prevPath, {
    blocks: editor.document,
    scrollTop: readEditorScrollTop(),
    sourceContent: previousTab.content,
  })
}


function shouldWaitForActiveTab(options: {
  pathChanged: boolean
  activeTabPath: string | null
  activeTab: Tab | undefined
}) {
  const { pathChanged, activeTabPath, activeTab } = options
  return pathChanged && !!activeTabPath && !activeTab
}


export function syncActivePathTransition(options: {
  prevPath: string | null
  pathChanged: boolean
  activeTabPath: string | null
  activeTab: Tab | undefined
  previousTab: Tab | undefined
  cache: Map<string, CachedTabState>
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  prevActivePathRef: MutableRefObject<string | null>
  editorContentPathRef: EditorContentPathRef
}) {
  const {
    prevPath,
    pathChanged,
    activeTabPath,
    activeTab,
    previousTab,
    cache,
    editor,
    editorMountedRef,
    prevActivePathRef,
    editorContentPathRef,
  } = options

  cachePreviousTabOnPathChange({
    prevPath,
    previousTab,
    pathChanged,
    editorMountedRef,
    cache,
    editor,
    editorContentPathRef,
  })
  if (shouldWaitForActiveTab({ pathChanged, activeTabPath, activeTab })) return true

  if (!preserveUntitledRenameState({
    prevPath,
    activeTabPath,
    activeTab,
    cache,
    editor,
    editorMountedRef,
    editorContentPathRef,
  })) {
    prevActivePathRef.current = activeTabPath
    return false
  }

  prevActivePathRef.current = activeTabPath
  return true
}


function markRawModeReswapPending(options: {
  activeTabPath: string | null
  cache: Map<string, CachedTabState>
  rawSwapPendingRef: MutableRefObject<boolean>
}) {
  const { activeTabPath, cache, rawSwapPendingRef } = options
  if (!activeTabPath) return false
  cache.delete(activeTabPath)
  rawSwapPendingRef.current = true
  return true
}


function currentEditorMatchesActiveTab(options: {
  activeTabPath: string | null
  activeTab: Tab | undefined
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
}) {
  const {
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
  } = options

  if (!activeTabPath || !activeTab || !editorMountedRef.current) return false
  if (typeof editor.blocksToMarkdownLossy !== 'function') return false

  const startedAt = now()
  const bodyMarkdown = trySerializeEditorBody(editor, 'active tab comparison')
  const matched = bodyMarkdown === normalizeTabBody({ content: activeTab.content })
  logEditorStabilityCheckTrace({
    durationMs: now() - startedAt,
    matched,
    filePath: activeTabPath,
    sourceBytes: activeTab.content.length,
  })
  return matched
}


function currentEditorMatchesEmptyHeadingTab(options: {
  activeTabPath: string | null
  activeTab: Tab | undefined
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
}) {
  const { activeTab } = options
  if (!activeTab || !startsWithEmptyHeading({ content: activeTab.content })) return false
  return currentEditorMatchesActiveTab(options)
}


function cachedActiveTabMatchesEditor(options: {
  activeTabPath: string | null
  activeTab: Tab | undefined
  cache: Map<string, CachedTabState>
  editorContentPathRef: EditorContentPathRef
}) {
  const { activeTabPath, activeTab, cache, editorContentPathRef } = options
  if (!activeTabPath || !activeTab || editorContentPathRef.current !== activeTabPath) return false
  return cache.get(activeTabPath)?.sourceContent === activeTab.content
}


function cacheStableActiveTabAndClearPending(options: {
  cache: Map<string, CachedTabState>
  activeTabPath: string | null
  activeTab: Tab | undefined
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
}) {
  const {
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
    pendingLocalContentRef,
  } = options

  cacheStableActivePath({
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
  })
  pendingLocalContentRef.current = null
  return true
}


function shouldKeepPendingLocalContent(options: {
  activeTabPath: string | null
  activeTab: Tab | undefined
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
}) {
  const {
    activeTabPath,
    activeTab,
    pendingLocalContentRef,
  } = options

  const pendingLocalContent = pendingLocalContentRef.current
  if (!activeTabPath || !activeTab || pendingLocalContent?.path !== activeTabPath) return false
  return true
}


function consumePendingLocalContent(options: {
  cache: Map<string, CachedTabState>
  activeTabPath: string | null
  activeTab: Tab | undefined
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
  pendingLocalContentRef: MutableRefObject<PendingLocalContent | null>
}) {
  const {
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
    pendingLocalContentRef,
  } = options

  const pendingLocalContent = pendingLocalContentRef.current
  if (!pendingLocalContent || pendingLocalContent.content !== activeTab?.content) return true
  return cacheStableActiveTabAndClearPending({
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
    pendingLocalContentRef,
  })
}


export function handleStableActivePath(options: StableActivePathOptions) {
  const {
    pathChanged,
    rawModeJustEnded,
    activeTabPath,
    cache,
    rawSwapPendingRef,
  } = options

  if (pathChanged) return false
  // A cached target may still be waiting for paint. Never associate the
  // currently displayed document with that target during an intervening render.
  if (activeTabPath && options.editorContentPathRef.current !== activeTabPath) return false
  if (rawModeJustEnded) {
    return !markRawModeReswapPending({ activeTabPath, cache, rawSwapPendingRef })
  }
  if (shouldKeepPendingLocalContent(options)) {
    return consumePendingLocalContent(options)
  }
  const contentResolution = resolveStableActivePathContent(options)
  if (contentResolution !== null) return contentResolution
  if (rawSwapPendingRef.current) return true

  cacheStableActivePath(options)
  return true
}


function resolveStableActivePathContent(options: StableActivePathOptions): boolean | null {
  return resolveCachedStableContent(options)
    ?? resolveEmptyHeadingStableContent(options)
    ?? resolveCurrentStableContent(options)
    ?? resolveStaleStableContent(options)
}


function resolveCachedStableContent(options: StableActivePathOptions): boolean | null {
  if (!cachedActiveTabMatchesEditor(options)) return null
  options.pendingLocalContentRef.current = null
  return true
}


function resolveEmptyHeadingStableContent(options: StableActivePathOptions): boolean | null {
  return currentEditorMatchesEmptyHeadingTab(options)
    ? cacheStableActiveTabAndClearPending(options)
    : null
}


function resolveStaleStableContent(options: StableActivePathOptions): boolean | null {
  return shouldRefreshStableActivePath(options) ? false : null
}


function resolveCurrentStableContent(options: StableActivePathOptions): boolean | null {
  return currentEditorMatchesActiveTab(options)
    ? cacheStableActiveTabAndClearPending(options)
    : null
}


function shouldRefreshStableActivePath(options: {
  activeTabPath: string | null
  activeTab: Tab | undefined
  cache: Map<string, CachedTabState>
}): boolean {
  const {
    activeTabPath,
    activeTab,
    cache,
  } = options

  if (!activeTabPath || !activeTab) return false
  const cachedState = cache.get(activeTabPath)
  return !cachedState || cachedState.sourceContent !== activeTab.content
}


export function shouldClearDomSelectionForScheduledSwap(options: {
  activeTabPath: string | null
  state: TabSwapState
}): boolean {
  const { activeTabPath, state } = options
  if (state.pathChanged) return true
  if (!activeTabPath || !state.activeTab) return false

  const cachedState = state.cache.get(activeTabPath)
  return !!cachedState && cachedState.sourceContent !== state.activeTab.content
}


function cacheStableActivePath(options: {
  cache: Map<string, CachedTabState>
  activeTabPath: string | null
  activeTab: Tab | undefined
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
}) {
  const {
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
  } = options

  if (!activeTabPath || !activeTab || !editorMountedRef.current) return
  editorContentPathRef.current = activeTabPath
  cacheEditorState(cache, activeTabPath, {
    blocks: editor.document,
    scrollTop: readEditorScrollTop(),
    sourceContent: activeTab.content,
  })
}


function preserveUntitledRenameState(options: {
  prevPath: string | null
  activeTabPath: string | null
  activeTab: Tab | undefined
  cache: Map<string, CachedTabState>
  editor: ReturnType<typeof useCreateBlockNote>
  editorMountedRef: MutableRefObject<boolean>
  editorContentPathRef: EditorContentPathRef
}) {
  const {
    prevPath,
    activeTabPath,
    activeTab,
    cache,
    editor,
    editorMountedRef,
    editorContentPathRef,
  } = options

  if (!prevPath || !activeTabPath) return false
  if (editorContentPathRef.current !== prevPath) return false
  if (!isUntitledRenameTransition(prevPath, activeTabPath, activeTab, editor)) return false

  cache.delete(prevPath)
  cacheStableActivePath({
    cache,
    activeTabPath,
    activeTab,
    editor,
    editorMountedRef,
    editorContentPathRef,
  })
  requestNextFrame(() => signalEditorTabSwapped(activeTabPath))
  return true
}
