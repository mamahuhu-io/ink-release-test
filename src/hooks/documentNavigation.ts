
import { isDocumentRootUnavailableError } from '../utils/documentAccessErrors'
import type { FileEntry } from '../types'
import { failDocumentOpenTrace, finishDocumentOpenTrace, markDocumentOpenTrace } from '../utils/documentOpenPerformance'
import { clearDocumentContentCache, getCachedDocumentContentEntry, hasResolvedCachedContent, isUnreadableDocumentContentError, loadContentForOpen } from './documentContentCache'
import { clearParsedDocumentBlockCache } from './editorParsedBlockCache'
import { filePathsMatch } from '../utils/filePathIdentity'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'


import type { Tab } from './useTabManagement'

/** Clear note-open caches. Call on document index reload to prevent stale content. */
export function clearPrefetchCache(): void {
  clearDocumentContentCache()
  clearParsedDocumentBlockCache()
}

interface NavigateToEntryOptions {
  retainOpenTabs?: boolean
  entry: FileEntry
  sourceEntry?: FileEntry
  forceReload?: boolean
  navSeqRef: React.MutableRefObject<number>
  tabsRef: React.MutableRefObject<Tab[]>
  activeTabPathRef: React.MutableRefObject<string | null>
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
  hasUnsavedChanges?: (path: string) => boolean
  onDocumentRootUnavailable?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onMissingDocumentPath?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onUnreadableDocumentContent?: (entry: FileEntry, error: unknown) => void | Promise<void>
}

export function syncActiveTabPath(
  activeTabPathRef: React.MutableRefObject<string | null>,
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>,
  path: string | null,
) {
  activeTabPathRef.current = path
  setActiveTabPath(path)
}

export function resetRequestedPathIfStillPending(
  requestedActiveTabPathRef: React.MutableRefObject<string | null>,
  activeTabPathRef: React.MutableRefObject<string | null>,
  pendingPath: string,
) {
  if (requestedActiveTabPathRef.current === pendingPath) {
    requestedActiveTabPathRef.current = activeTabPathRef.current
  }
}

export function setSingleTab(
  tabsRef: React.MutableRefObject<Tab[]>,
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>,
  nextTab: Tab,
  retainOpenTabs = false,
) {
  const previous = tabsRef.current
  const exists = previous.some(tab => filePathsMatch(tab.entry.path, nextTab.entry.path))
  const next = retainOpenTabs
    ? exists ? previous.map(tab => filePathsMatch(tab.entry.path, nextTab.entry.path) ? nextTab : tab) : [...previous, nextTab]
    : [nextTab]
  tabsRef.current = next
  setTabs(next)
}

function clearTabs(
  tabsRef: React.MutableRefObject<Tab[]>,
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>,
) {
  tabsRef.current = []
  setTabs([])
}

export function normalizeOpenEntry(entry: FileEntry): FileEntry | null {
  const path = typeof entry.path === 'string' ? entry.path.trim() : ''
  if (!path) return null
  return normalizeFileEntry({ ...entry, path })
}

function callbackEntryForLoadFailure(entry: FileEntry, sourceEntry?: FileEntry): FileEntry {
  return sourceEntry ? { ...sourceEntry, path: entry.path } : entry
}

function isAlreadyViewingPath(
  tabsRef: React.MutableRefObject<Tab[]>,
  activeTabPathRef: React.MutableRefObject<string | null>,
  path: string,
) {
  return filePathsMatch(activeTabPathRef.current, path)
    || tabsRef.current.some((tab) => filePathsMatch(tab.entry.path, path))
}

function startEntryNavigation(options: {
  entry: FileEntry
  navSeqRef: React.MutableRefObject<number>
  activeTabPathRef: React.MutableRefObject<string | null>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const {
    entry,
    navSeqRef,
    activeTabPathRef,
    setActiveTabPath,
  } = options

  const seq = ++navSeqRef.current
  const cachedEntry = getCachedDocumentContentEntry(entry.path)
  syncActiveTabPath(activeTabPathRef, setActiveTabPath, entry.path)
  if (hasResolvedCachedContent(cachedEntry)) {
    markDocumentOpenTrace(entry.path, 'cacheReady')
  }

  return { seq, cachedEntry }
}

function openBinaryEntry(options: {
  retainOpenTabs?: boolean
  entry: FileEntry
  navSeqRef: React.MutableRefObject<number>
  tabsRef: React.MutableRefObject<Tab[]>
  activeTabPathRef: React.MutableRefObject<string | null>
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const {
    entry,
    navSeqRef,
    tabsRef,
    activeTabPathRef,
    setTabs,
    setActiveTabPath,
  } = options

  navSeqRef.current += 1
  syncActiveTabPath(activeTabPathRef, setActiveTabPath, entry.path)
  setSingleTab(tabsRef, setTabs, { entry, content: '' }, options.retainOpenTabs)
  finishDocumentOpenTrace(entry.path)
}

function isMissingDocumentPathError(error: unknown): boolean {
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : String(error)
  return /does not exist|not found|enoent/i.test(message)
}

function shouldApplyLoadedEntry(options: {
  seq: number
  navSeqRef: React.MutableRefObject<number>
  content: string
  forceReload: boolean
  activeTabPathRef: React.MutableRefObject<string | null>
  tabsRef: React.MutableRefObject<Tab[]>
  path: string
}) {
  const {
    seq,
    navSeqRef,
    content,
    forceReload,
    activeTabPathRef,
    tabsRef,
    path,
  } = options

  if (navSeqRef.current !== seq) return false
  if (forceReload) return true
  if (!filePathsMatch(activeTabPathRef.current, path)) return true
  const openTab = tabsRef.current.find((tab) => filePathsMatch(tab.entry.path, path))
  return !openTab || openTab.pendingContent === true || openTab.content !== content
}

type EntryLoadFailureKind =
  | 'document-root-unavailable'
  | 'missing-path'
  | 'unreadable-content'
  | 'load-failed'

type RecoverableEntryLoadFailureKind = Exclude<EntryLoadFailureKind, 'load-failed'>

function getEntryLoadFailureKind(error: unknown): EntryLoadFailureKind {
  if (isDocumentRootUnavailableError(error)) return 'document-root-unavailable'
  if (isMissingDocumentPathError(error)) return 'missing-path'
  if (isUnreadableDocumentContentError(error)) return 'unreadable-content'
  return 'load-failed'
}

function resetFailedEntrySelection(options: {
  preserveSelection?: () => void
  tabsRef: React.MutableRefObject<Tab[]>
  activeTabPathRef: React.MutableRefObject<string | null>
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const { tabsRef, activeTabPathRef, setTabs, setActiveTabPath } = options
  if (options.preserveSelection) {
    options.preserveSelection()
    return
  }
  clearTabs(tabsRef, setTabs)
  syncActiveTabPath(activeTabPathRef, setActiveTabPath, null)
}

function runEntryFailureCallback(options: {
  callback?: (entry: FileEntry, error: unknown) => void | Promise<void>
  entry: FileEntry
  error: unknown
  warning: string
}) {
  const { callback, entry, error, warning } = options
  Promise.resolve(callback?.(entry, error)).catch((callbackError) => {
    console.warn(warning, callbackError)
  })
}

function handleRecoverableEntryLoadFailure(options: {
  preserveSelection?: () => void
  kind: RecoverableEntryLoadFailureKind
  entry: FileEntry
  callbackEntry: FileEntry
  tabsRef: React.MutableRefObject<Tab[]>
  activeTabPathRef: React.MutableRefObject<string | null>
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
  error: unknown
  onDocumentRootUnavailable?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onMissingDocumentPath?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onUnreadableDocumentContent?: (entry: FileEntry, error: unknown) => void | Promise<void>
}) {
  const {
    kind,
    entry,
    callbackEntry,
    tabsRef,
    activeTabPathRef,
    setTabs,
    setActiveTabPath,
    error,
    onDocumentRootUnavailable,
    onMissingDocumentPath,
    onUnreadableDocumentContent,
  } = options

  if (kind === 'document-root-unavailable') {
    clearPrefetchCache()
  }

  resetFailedEntrySelection({
    preserveSelection: options.preserveSelection,
    tabsRef,
    activeTabPathRef,
    setTabs,
    setActiveTabPath,
  })
  failDocumentOpenTrace(entry.path, kind)

  if (kind === 'document-root-unavailable') {
    runEntryFailureCallback({
      callback: onDocumentRootUnavailable,
      entry: callbackEntry,
      error,
      warning: 'Failed to handle unavailable document root:',
    })
    return
  }

  if (kind === 'missing-path') {
    runEntryFailureCallback({
      callback: onMissingDocumentPath,
      entry: callbackEntry,
      error,
      warning: 'Failed to handle missing document path:',
    })
    return
  }

  runEntryFailureCallback({
    callback: onUnreadableDocumentContent,
    entry: callbackEntry,
    error,
    warning: 'Failed to handle unreadable document content:',
  })
}

function handleEntryLoadFailure(options: {
  preserveSelection?: () => void
  entry: FileEntry
  callbackEntry: FileEntry
  seq: number
  navSeqRef: React.MutableRefObject<number>
  tabsRef: React.MutableRefObject<Tab[]>
  activeTabPathRef: React.MutableRefObject<string | null>
  setTabs: React.Dispatch<React.SetStateAction<Tab[]>>
  setActiveTabPath: React.Dispatch<React.SetStateAction<string | null>>
  error: unknown
  onDocumentRootUnavailable?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onMissingDocumentPath?: (entry: FileEntry, error: unknown) => void | Promise<void>
  onUnreadableDocumentContent?: (entry: FileEntry, error: unknown) => void | Promise<void>
}) {
  const {
    entry,
    callbackEntry,
    seq,
    navSeqRef,
    tabsRef,
    activeTabPathRef,
    setTabs,
    setActiveTabPath,
    error,
    onDocumentRootUnavailable,
    onMissingDocumentPath,
    onUnreadableDocumentContent,
  } = options

  console.warn('Failed to load document content:', error)
  if (navSeqRef.current !== seq) return

  const failureKind = getEntryLoadFailureKind(error)
  if (failureKind !== 'load-failed') {
    handleRecoverableEntryLoadFailure({
      preserveSelection: options.preserveSelection,
      kind: failureKind,
      entry,
      callbackEntry,
      tabsRef,
      activeTabPathRef,
      setTabs,
      setActiveTabPath,
      error,
      onDocumentRootUnavailable,
      onMissingDocumentPath,
      onUnreadableDocumentContent,
    })
    return
  }

  resetFailedEntrySelection({
    preserveSelection: options.preserveSelection,
    tabsRef,
    activeTabPathRef,
    setTabs,
    setActiveTabPath,
  })
  failDocumentOpenTrace(entry.path, 'load-failed')
}

function reopenAlreadyViewingEntry({
  entry,
  tabsRef,
  activeTabPathRef,
  setActiveTabPath,
  hasUnsavedChanges,
}: Pick<NavigateToEntryOptions, 'entry' | 'tabsRef' | 'activeTabPathRef' | 'setActiveTabPath' | 'hasUnsavedChanges'>): boolean {
  if (!isAlreadyViewingPath(tabsRef, activeTabPathRef, entry.path)) return false
  if (!hasUnsavedChanges?.(entry.path)) return false
  syncActiveTabPath(activeTabPathRef, setActiveTabPath, entry.path)
  finishDocumentOpenTrace(entry.path)
  return true
}

async function loadTextEntry(options: Required<Pick<NavigateToEntryOptions, 'forceReload'>> & NavigateToEntryOptions) {
  const { entry, sourceEntry, forceReload, tabsRef, setTabs, activeTabPathRef, setActiveTabPath } = options
  const previousPath = activeTabPathRef.current
  const { seq, cachedEntry } = startEntryNavigation(options)
  try {
    markDocumentOpenTrace(entry.path, 'contentLoadStart')
    const content = await loadContentForOpen({ entry, forceReload, cachedEntry })
    markDocumentOpenTrace(entry.path, 'contentLoadEnd')
    if (!shouldApplyLoadedEntry({ ...options, seq, content, path: entry.path })) return
    setSingleTab(tabsRef, setTabs, { entry, content }, options.retainOpenTabs)
  } catch (err) {
    handleEntryLoadFailure({
      ...options,
      preserveSelection: options.retainOpenTabs
        ? () => syncActiveTabPath(activeTabPathRef, setActiveTabPath, previousPath)
        : undefined,
      callbackEntry: callbackEntryForLoadFailure(entry, sourceEntry),
      seq,
      error: err,
    })
  }
}

export async function navigateToEntry(options: NavigateToEntryOptions) {
  const forceReload = options.forceReload ?? false

  if (options.entry.fileKind === 'binary') {
    openBinaryEntry(options)
    return
  }

  if (!forceReload && reopenAlreadyViewingEntry(options)) return

  await loadTextEntry({ ...options, forceReload })
}

