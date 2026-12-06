import { syncActiveTabPath, resetRequestedPathIfStillPending, setSingleTab, normalizeOpenEntry, navigateToEntry } from './documentNavigation'
export { clearPrefetchCache } from './documentNavigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileEntry } from '../types'
import { beginDocumentOpenTrace, failDocumentOpenTrace, markDocumentOpenTrace } from '../utils/documentOpenPerformance'
import { cacheDocumentContent as cacheDocumentContentInMemory, DOCUMENT_CONTENT_CACHE_LIMIT, DOCUMENT_CONTENT_CACHE_MAX_BYTES, DOCUMENT_CONTENT_ENTRY_MAX_BYTES, DOCUMENT_CONTENT_PREFETCH_CONCURRENCY, prefetchDocumentContent as prefetchDocumentContentInMemory, type DocumentContentRequestOptions } from './documentContentCache'

import { filePathsMatch } from '../utils/filePathIdentity'

import { restoredDocumentTabs } from './restoredDocumentTabs'

interface Tab {
  entry: FileEntry
  content: string
  pendingContent?: boolean
}

export {
  DOCUMENT_CONTENT_CACHE_LIMIT,
  DOCUMENT_CONTENT_CACHE_MAX_BYTES,
  DOCUMENT_CONTENT_ENTRY_MAX_BYTES,
  DOCUMENT_CONTENT_PREFETCH_CONCURRENCY,
}

export function prefetchDocumentContent(target: string | FileEntry, options?: DocumentContentRequestOptions): void {
  prefetchDocumentContentInMemory(target, options)
}

export function cacheDocumentContent(
  path: string,
  content: string,
  entry?: FileEntry,
  options?: DocumentContentRequestOptions,
): void {
  cacheDocumentContentInMemory(path, content, entry, options)
}

export type { Tab }

interface TabManagementOptions {
  retainOpenTabs?: boolean
  beforeNavigate?: (fromPath: string, toPath: string) => Promise<void>
  hasUnsavedChanges?: (path: string) => boolean
  onDocumentRootUnavailable?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onMissingDocumentPath?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onUnreadableDocumentContent?: (entry: FileEntry, error: unknown) => void | Promise<void>
}

export function useTabManagement(options: TabManagementOptions = {}) {
  const retainOpenTabs = options.retainOpenTabs ?? false
  const [tabs, commitTabs] = useState<Tab[]>([])
  const [activeTabPath, setActiveTabPath] = useState<string | null>(null)
  const activeTabPathRef = useRef(activeTabPath)
  const requestedActiveTabPathRef = useRef<string | null>(activeTabPath)
  useEffect(() => { activeTabPathRef.current = activeTabPath })
  const tabsRef = useRef(tabs)

  // Rename callers update a tab and navigate to its new path in the same turn.
  // Keep the navigation snapshot current before React commits the state update.
  const setTabs = useCallback<React.Dispatch<React.SetStateAction<Tab[]>>>((update) => {
    const next = typeof update === 'function' ? update(tabsRef.current) : update
    tabsRef.current = next
    commitTabs(next)
  }, [])

  // Sequence counter for rapid-switch safety: only the latest navigation wins.
  const navSeqRef = useRef(0)
  const beforeNavigateSeqRef = useRef(0)
  const beforeNavigate = options.beforeNavigate
  const hasUnsavedChanges = options.hasUnsavedChanges
  const onDocumentRootUnavailable = options.onDocumentRootUnavailable
  const onMissingDocumentPath = options.onMissingDocumentPath
  const onUnreadableDocumentContent = options.onUnreadableDocumentContent

  const executeNavigationWithBoundary = useCallback(async (
    targetPath: string,
    navigate: () => void | Promise<void>,
  ) => {
    const seq = ++beforeNavigateSeqRef.current
    const currentPath = activeTabPathRef.current
    if (beforeNavigate && currentPath && !filePathsMatch(currentPath, targetPath)) {
      try {
        markDocumentOpenTrace(targetPath, 'beforeNavigateStart')
        await beforeNavigate(currentPath, targetPath)
        markDocumentOpenTrace(targetPath, 'beforeNavigateEnd')
      } catch (err) {
        console.warn('Failed to persist document before navigation:', err)
        failDocumentOpenTrace(targetPath, 'before-navigate-failed')
        return false
      }
      if (beforeNavigateSeqRef.current !== seq) return false
    }
    await navigate()
    return true
  }, [beforeNavigate])

  /** Open a document, retaining other buffers when document tabs are enabled. */
  const handleSelectDocument = useCallback(async (entry: FileEntry) => {
    const openEntry = normalizeOpenEntry(entry)
    if (!openEntry) return
    requestedActiveTabPathRef.current = openEntry.path
    const alreadyViewingDirtyEntry = filePathsMatch(openEntry.path, activeTabPathRef.current)
      && !!hasUnsavedChanges?.(openEntry.path)
    if (!alreadyViewingDirtyEntry) {
      beginDocumentOpenTrace(openEntry.path, 'select-note')
    }
    const navigated = await executeNavigationWithBoundary(openEntry.path, () => navigateToEntry({
      entry: openEntry,
      sourceEntry: entry,
      retainOpenTabs,
      navSeqRef,
      tabsRef,
      activeTabPathRef,
      setTabs,
      setActiveTabPath,
      hasUnsavedChanges,
      onDocumentRootUnavailable,
      onMissingDocumentPath,
      onUnreadableDocumentContent,
    }))
    if (!navigated) {
      resetRequestedPathIfStillPending(requestedActiveTabPathRef, activeTabPathRef, openEntry.path)
    }
  }, [setTabs, executeNavigationWithBoundary, hasUnsavedChanges, onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent, retainOpenTabs])

  const handleSwitchTab = useCallback(async (path: string) => {
    if (retainOpenTabs && !tabsRef.current.some(tab => filePathsMatch(tab.entry.path, path))) return
    requestedActiveTabPathRef.current = path
    const navigated = await executeNavigationWithBoundary(path, async () => {
      const tab = tabsRef.current.find(tab => filePathsMatch(tab.entry.path, path))
      if (retainOpenTabs && !tab) return
      if (!retainOpenTabs || hasUnsavedChanges?.(path)) {
        navSeqRef.current += 1
        syncActiveTabPath(activeTabPathRef, setActiveTabPath, path)
        return
      }
      if (tab) await navigateToEntry({
        entry: tab.entry, retainOpenTabs, forceReload: true,
        navSeqRef, tabsRef, activeTabPathRef, setTabs, setActiveTabPath,
        hasUnsavedChanges, onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent,
      })
    })
    if (!navigated) resetRequestedPathIfStillPending(requestedActiveTabPathRef, activeTabPathRef, path)
  }, [setTabs, executeNavigationWithBoundary, retainOpenTabs, hasUnsavedChanges, onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent])

  const restoreTabEntries = useCallback((entries: FileEntry[]) => {
    if (!retainOpenTabs) return
    const next = restoredDocumentTabs(entries, tabsRef.current)
    tabsRef.current = next
    setTabs(next)
  }, [setTabs, retainOpenTabs])

  /** Open a tab with known content — no IPC round-trip. Used for newly created notes. */
  const openTabWithContent = useCallback((entry: FileEntry, content: string) => {
    const openEntry = normalizeOpenEntry(entry)
    if (!openEntry) return
    requestedActiveTabPathRef.current = openEntry.path
    void executeNavigationWithBoundary(openEntry.path, () => {
      cacheDocumentContent(openEntry.path, content, openEntry)
      setSingleTab(tabsRef, setTabs, { entry: openEntry, content }, retainOpenTabs)
      syncActiveTabPath(activeTabPathRef, setActiveTabPath, openEntry.path)
    }).then((navigated) => {
      if (!navigated) resetRequestedPathIfStillPending(requestedActiveTabPathRef, activeTabPathRef, openEntry.path)
    })
  }, [setTabs, executeNavigationWithBoundary, retainOpenTabs])

  const handleReplaceActiveTab = useCallback(async (entry: FileEntry) => {
    const openEntry = normalizeOpenEntry(entry)
    if (!openEntry) return
    requestedActiveTabPathRef.current = openEntry.path
    const replacingDifferentEntry = !filePathsMatch(openEntry.path, activeTabPathRef.current)
    if (replacingDifferentEntry) {
      beginDocumentOpenTrace(openEntry.path, 'replace-active-tab')
    }
    const navigated = await executeNavigationWithBoundary(openEntry.path, () => navigateToEntry({
      entry: openEntry,
      sourceEntry: entry,
      forceReload: !replacingDifferentEntry,
      retainOpenTabs,
      navSeqRef,
      tabsRef,
      activeTabPathRef,
      setTabs,
      setActiveTabPath,
      onDocumentRootUnavailable,
      onMissingDocumentPath,
      onUnreadableDocumentContent,
    }))
    if (!navigated) {
      resetRequestedPathIfStillPending(requestedActiveTabPathRef, activeTabPathRef, openEntry.path)
    }
  }, [setTabs, executeNavigationWithBoundary, onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent, retainOpenTabs])

  /** Adopt a durable recovery copy without persisting the interrupted original. */
  const adoptRecoveryCopy = useCallback((snapshot: { path: string; content: string }, entry: FileEntry, recoveredContent = snapshot.content) => {
    const openEntry = normalizeOpenEntry(entry)
    if (!openEntry) return false
    const source = tabsRef.current.find(tab => tab.entry.path === snapshot.path)
    if (source && source.content !== snapshot.content) return false
    const copy = { entry: openEntry, content: recoveredContent }
    navSeqRef.current += 1
    beforeNavigateSeqRef.current += 1
    setTabs(source
      ? tabsRef.current.map(tab => tab === source ? copy : tab)
      : [...tabsRef.current, copy])
    if (!activeTabPathRef.current || activeTabPathRef.current === snapshot.path) {
      syncActiveTabPath(activeTabPathRef, setActiveTabPath, openEntry.path)
      requestedActiveTabPathRef.current = openEntry.path
    }
    return true
  }, [setTabs])

  // Removal after an explicit delete must not write the deleted file back to disk.
  const removeTab = useCallback((path: string) => {
    const index = tabsRef.current.findIndex(tab => filePathsMatch(tab.entry.path, path))
    if (index < 0) return
    navSeqRef.current += 1
    beforeNavigateSeqRef.current += 1
    const next = tabsRef.current.filter(tab => !filePathsMatch(tab.entry.path, path))
    tabsRef.current = next
    setTabs(next)
    if (filePathsMatch(activeTabPathRef.current, path)) {
      const neighbor = next[Math.min(index, next.length - 1)]
      syncActiveTabPath(activeTabPathRef, setActiveTabPath, neighbor?.entry.path ?? null)
      if (neighbor?.pendingContent) void navigateToEntry({
        entry: neighbor.entry, retainOpenTabs, forceReload: true,
        navSeqRef, tabsRef, activeTabPathRef, setTabs, setActiveTabPath,
        onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent,
      })
    }
    requestedActiveTabPathRef.current = activeTabPathRef.current
  }, [setTabs, retainOpenTabs, onDocumentRootUnavailable, onMissingDocumentPath, onUnreadableDocumentContent])

  const handleCloseTab = useCallback(async (path: string) => {
    const index = tabsRef.current.findIndex(tab => filePathsMatch(tab.entry.path, path))
    if (index < 0) return
    const remaining = tabsRef.current.filter(tab => !filePathsMatch(tab.entry.path, path))
    const nextPath = remaining[Math.min(index, remaining.length - 1)]?.entry.path ?? null
    try {
      await beforeNavigate?.(path, nextPath ?? '')
    } catch (error) {
      console.warn('Failed to persist document before closing:', error)
      return
    }
    removeTab(path)
  }, [beforeNavigate, removeTab])

  const closeAllTabs = useCallback(() => {
    navSeqRef.current += 1
    beforeNavigateSeqRef.current += 1
    tabsRef.current = []
    setTabs([])
    requestedActiveTabPathRef.current = null
    syncActiveTabPath(activeTabPathRef, setActiveTabPath, null)
  }, [setTabs])

  return {
    tabs,
    setTabs,
    activeTabPath,
    activeTabPathRef,
    requestedActiveTabPathRef,
    handleSelectDocument,
    openTabWithContent,
    restoreTabEntries,
    handleSwitchTab,
    handleCloseTab,
    removeTab,
    adoptRecoveryCopy,
    handleReplaceActiveTab,
    closeAllTabs,
  }
}
