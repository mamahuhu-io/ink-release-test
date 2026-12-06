import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { isTauri } from '../mock-tauri/index'
import { cleanupTauriEventListener } from '../utils/tauriEventCleanup'
import { normalizeFilePathSeparators } from '../utils/filePathIdentity'
import { isPathInsideDocumentRoot } from '../utils/documentPathScope'

export const DOCUMENT_FILES_CHANGED_EVENT = 'document-files-changed'
export const DIRECTORY_WATCHER_DEBOUNCE_MS = 350
export const INTERNAL_WRITE_SUPPRESSION_MS = 4000

type WatchPath = string
type TimestampProvider = () => number

interface DocumentFilesChangedPayload {
  documentRootPath: WatchPath
  paths: WatchPath[]
}

interface UseDirectoryWatcherOptions {
  documentRootPath?: WatchPath
  documentRootPaths?: WatchPath[]
  onFilesChanged: (paths: WatchPath[]) => Promise<void> | void
  debounceMs?: number
  filterChangedPaths?: (paths: WatchPath[]) => WatchPath[]
}

interface ChangedPathOptions {
  path: WatchPath
  documentRootPath: WatchPath
}

interface PathContainmentOptions {
  path: WatchPath
  parent: WatchPath
}

function isAbsoluteWatchPath(path: WatchPath): boolean {
  return path.startsWith('/') || /^[A-Za-z]:\//u.test(path)
}

function trimTrailingSlash(path: WatchPath): WatchPath {
  if (/^[A-Za-z]:\/$/u.test(path)) return path
  return path.length > 1 ? path.replace(/\/+$/u, '') : path
}

export function normalizeWatchPath(path: WatchPath): WatchPath {
  return trimTrailingSlash(normalizeFilePathSeparators(path).replace(/^\/private\/tmp(?=\/|$)/u, '/tmp'))
}

export function resolveChangedPath({ path, documentRootPath }: ChangedPathOptions): WatchPath {
  const normalizedPath = normalizeWatchPath(path)
  if (isAbsoluteWatchPath(normalizedPath)) return normalizedPath
  const root = normalizeWatchPath(documentRootPath)
  const separator = root.endsWith('/') ? '' : '/'
  return normalizeWatchPath(`${root}${separator}${normalizedPath}`)
}

function isSamePathOrChild({ path, parent }: PathContainmentOptions): boolean {
  const normalizedPath = normalizeWatchPath(path)
  const normalizedParent = normalizeWatchPath(parent)
  if (normalizedParent === '/') return normalizedPath.startsWith('/')
  return isPathInsideDocumentRoot(normalizedPath, normalizedParent)
}

function uniqueWatchRoots(paths: WatchPath[]): WatchPath[] {
  return [...new Set(paths.map(normalizeWatchPath).filter(Boolean))]
}

function watchRootsFromOptions(documentRootPath?: WatchPath, documentRootPaths?: WatchPath[]): WatchPath[] {
  if (documentRootPaths && documentRootPaths.length > 0) return uniqueWatchRoots(documentRootPaths)
  return uniqueWatchRoots(documentRootPath ? [documentRootPath] : [])
}

function watchRootsKeyFor(watchRoots: readonly WatchPath[]): string {
  return watchRoots.join('\u0000')
}

function useWatchRootsRef(watchRoots: WatchPath[]) {
  const watchRootsRef = useRef(watchRoots)
  const watchRootsKey = watchRootsKeyFor(watchRoots)

  useEffect(() => {
    watchRootsRef.current = watchRoots
  }, [watchRoots])

  return { watchRootsRef, watchRootsKey }
}

function rootForPath(path: WatchPath, roots: readonly WatchPath[]): WatchPath | null {
  const normalizedPath = normalizeWatchPath(path)
  return roots.find((root) => isSamePathOrChild({ path: normalizedPath, parent: root })) ?? null
}

function resolvePathForKnownRoots({
  path,
  fallbackRoot,
  roots,
}: {
  path: WatchPath
  fallbackRoot: WatchPath
  roots: readonly WatchPath[]
}): WatchPath | null {
  const normalizedPath = normalizeWatchPath(path)
  if (isAbsoluteWatchPath(normalizedPath)) return normalizedPath
  const root = fallbackRoot || roots[0]
  return root ? resolveChangedPath({ path: normalizedPath, documentRootPath: root }) : null
}

function eventRootForPayload(documentRootPath: WatchPath, roots: readonly WatchPath[]): WatchPath | null {
  const eventRoot = normalizeWatchPath(documentRootPath)
  return roots.some((root) => isSamePathOrChild({ path: eventRoot, parent: root })) ? eventRoot : null
}

function pruneRecentWrites(writes: Map<string, number>, now: number) {
  for (const [path, timestamp] of writes) {
    if (now - timestamp > INTERNAL_WRITE_SUPPRESSION_MS) writes.delete(path)
  }
}

function useLatestRef<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  }, [value])
  return ref
}

function useDocumentRootPathRef(documentRootPath: WatchPath) {
  const documentRootPathRef = useRef(normalizeWatchPath(documentRootPath))

  useEffect(() => {
    documentRootPathRef.current = normalizeWatchPath(documentRootPath)
  }, [documentRootPath])

  return documentRootPathRef
}

export function useRecentDocumentWrites({
  documentRootPath = '',
  documentRootPaths,
  now = Date.now,
}: {
  documentRootPath?: WatchPath
  documentRootPaths?: WatchPath[]
  now?: TimestampProvider
}) {
  const recentWritesRef = useRef<Map<string, number>>(new Map())
  const watchRoots = useMemo(() => watchRootsFromOptions(documentRootPath, documentRootPaths), [documentRootPath, documentRootPaths])
  const { watchRootsRef, watchRootsKey } = useWatchRootsRef(watchRoots)
  const documentRootPathRef = useDocumentRootPathRef(documentRootPath)

  useEffect(() => {
    void watchRootsKey
    recentWritesRef.current.clear()
  }, [watchRootsKey])

  const markInternalWrite = useCallback((path: WatchPath) => {
    const resolvedPath = resolvePathForKnownRoots({
      path,
      fallbackRoot: documentRootPathRef.current,
      roots: watchRootsRef.current,
    })
    if (resolvedPath && rootForPath(resolvedPath, watchRootsRef.current)) {
      recentWritesRef.current.set(resolvedPath, now())
    }
  }, [now, documentRootPathRef, watchRootsRef])

  const filterExternalPaths = useCallback((paths: WatchPath[]) => {
    if (watchRootsRef.current.length === 0 || paths.length === 0) return paths
    const currentTime = now()
    pruneRecentWrites(recentWritesRef.current, currentTime)
    return paths.filter((path) => {
      const resolvedPath = resolvePathForKnownRoots({
        path,
        fallbackRoot: documentRootPathRef.current,
        roots: watchRootsRef.current,
      })
      return !resolvedPath || !recentWritesRef.current.has(resolvedPath)
    })
  }, [now, documentRootPathRef, watchRootsRef])

  return { markInternalWrite, filterExternalPaths }
}

function clearRefreshQueue({
  debounceTimerRef,
  queuedPathsRef,
  fullRefreshPendingRef,
}: {
  debounceTimerRef: RefObject<ReturnType<typeof setTimeout> | null>
  queuedPathsRef: RefObject<Set<string>>
  fullRefreshPendingRef: RefObject<boolean>
}) {
  if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
  debounceTimerRef.current = null
  queuedPathsRef.current.clear()
  fullRefreshPendingRef.current = false
}

function addQueuedChangedPaths({
  root,
  paths,
  queuedPaths,
  fullRefreshPendingRef,
}: {
  root: WatchPath
  paths: WatchPath[]
  queuedPaths: Set<string>
  fullRefreshPendingRef: RefObject<boolean>
}) {
  if (paths.length === 0) {
    fullRefreshPendingRef.current = true
    return
  }
  for (const path of paths) {
    const resolvedPath = resolveChangedPath({ path, documentRootPath: root })
    if (isSamePathOrChild({ path: resolvedPath, parent: root })) queuedPaths.add(resolvedPath)
  }
}

function hasRefreshWork({
  queuedPathsRef,
  fullRefreshPendingRef,
}: {
  queuedPathsRef: RefObject<Set<string>>
  fullRefreshPendingRef: RefObject<boolean>
}) {
  return fullRefreshPendingRef.current || queuedPathsRef.current.size > 0
}

function pendingRefreshPaths({
  queuedPathsRef,
  fullRefreshPendingRef,
}: {
  queuedPathsRef: RefObject<Set<string>>
  fullRefreshPendingRef: RefObject<boolean>
}) {
  const fullRefresh = fullRefreshPendingRef.current
  return {
    fullRefresh,
    queuedPaths: fullRefresh ? [] : Array.from(queuedPathsRef.current),
  }
}

function filteredRefreshPaths({
  fullRefresh,
  queuedPaths,
  filterChangedPaths,
}: {
  fullRefresh: boolean
  queuedPaths: WatchPath[]
  filterChangedPaths?: (paths: WatchPath[]) => WatchPath[]
}) {
  return fullRefresh ? queuedPaths : filterChangedPaths?.(queuedPaths) ?? queuedPaths
}

function handleWatcherEvent({
  event,
  roots,
  enqueueChangedPaths,
}: {
  event: { payload: DocumentFilesChangedPayload }
  roots: readonly WatchPath[]
  enqueueChangedPaths: (root: WatchPath, paths: WatchPath[]) => void
}) {
  const root = eventRootForPayload(event.payload.documentRootPath, roots)
  if (root) enqueueChangedPaths(root, event.payload.paths ?? [])
}

function notifyDocumentChanges(
  onFilesChangedRef: RefObject<UseDirectoryWatcherOptions['onFilesChanged']>,
  paths: WatchPath[],
) {
  void Promise.resolve().then(() => onFilesChangedRef.current(paths)).catch((err) => {
    console.warn('Directory watcher refresh failed:', err)
  })
}

function useDeferredDocumentChanges(onFilesChangedRef: RefObject<UseDirectoryWatcherOptions['onFilesChanged']>) {
  const pathsRef = useRef(new Set<WatchPath>())
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancel = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    pathsRef.current.clear()
  }, [])
  const defer = useCallback((paths: WatchPath[]) => {
    for (const path of paths) pathsRef.current.add(path)
    if (timerRef.current || pathsRef.current.size === 0) return
    timerRef.current = setTimeout(() => {
      const pendingPaths = [...pathsRef.current]
      cancel()
      notifyDocumentChanges(onFilesChangedRef, pendingPaths)
    }, INTERNAL_WRITE_SUPPRESSION_MS)
  }, [cancel, onFilesChangedRef])
  return { cancel, defer }
}

function usePendingDocumentRefresh({
  onFilesChanged,
  filterChangedPaths,
  debounceMs,
}: {
  onFilesChanged: UseDirectoryWatcherOptions['onFilesChanged']
  filterChangedPaths: UseDirectoryWatcherOptions['filterChangedPaths']
  debounceMs: number
}) {
  const onFilesChangedRef = useLatestRef(onFilesChanged)
  const filterChangedPathsRef = useLatestRef(filterChangedPaths)
  const { cancel: cancelDeferredRefresh, defer: deferRefresh } = useDeferredDocumentChanges(onFilesChangedRef)
  const queuedPathsRef = useRef<Set<string>>(new Set())
  const fullRefreshPendingRef = useRef(false)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearImmediateRefresh = useCallback(() => clearRefreshQueue({
    debounceTimerRef,
    queuedPathsRef,
    fullRefreshPendingRef,
  }), [])

  const flushQueuedRefresh = useCallback(() => {
    const { fullRefresh, queuedPaths } = pendingRefreshPaths({ queuedPathsRef, fullRefreshPendingRef })
    clearImmediateRefresh()
    const filteredPaths = filteredRefreshPaths({
      fullRefresh,
      queuedPaths,
      filterChangedPaths: filterChangedPathsRef.current,
    })
    const immediatePaths = new Set(filteredPaths)
    deferRefresh(queuedPaths.filter(path => !immediatePaths.has(path)))
    if (!fullRefresh && filteredPaths.length === 0) return
    notifyDocumentChanges(onFilesChangedRef, filteredPaths)
  }, [clearImmediateRefresh, deferRefresh, filterChangedPathsRef, onFilesChangedRef])

  const enqueueChangedPaths = useCallback((root: WatchPath, paths: WatchPath[]) => {
    if (!root) return
    addQueuedChangedPaths({
      root,
      paths,
      queuedPaths: queuedPathsRef.current,
      fullRefreshPendingRef,
    })
    if (!hasRefreshWork({ queuedPathsRef, fullRefreshPendingRef })) return
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(flushQueuedRefresh, debounceMs)
  }, [debounceMs, flushQueuedRefresh])

  const clearPendingRefresh = useCallback(() => {
    clearImmediateRefresh()
    cancelDeferredRefresh()
  }, [cancelDeferredRefresh, clearImmediateRefresh])
  return { clearPendingRefresh, enqueueChangedPaths }
}

function useNativeDirectoryWatcher({
  watchRoots,
  watchRootsKey,
  enqueueChangedPaths,
  clearPendingRefresh,
}: {
  watchRoots: WatchPath[]
  watchRootsKey: string
  enqueueChangedPaths: (root: WatchPath, paths: WatchPath[]) => void
  clearPendingRefresh: () => void
}) {
  useEffect(() => {
    void watchRootsKey
    if (watchRoots.length === 0 || !isTauri()) return

    let cancelled = false
    let unlisten: UnlistenFn | null = null

    void listen<DocumentFilesChangedPayload>(DOCUMENT_FILES_CHANGED_EVENT, (event) => {
      handleWatcherEvent({ event, roots: watchRoots, enqueueChangedPaths })
    }).then((nextUnlisten) => {
      if (cancelled) {
        cleanupTauriEventListener(nextUnlisten)
      } else {
        unlisten = nextUnlisten
      }
    }).catch((err) => {
      console.warn('Failed to subscribe to directory watcher events:', err)
    })

    for (const root of watchRoots) {
      void invoke('start_directory_watcher', { path: root }).catch((err) => {
        console.warn('Failed to start directory watcher:', err)
      })
    }

    return () => {
      cancelled = true
      clearPendingRefresh()
      cleanupTauriEventListener(unlisten)
      void invoke('stop_directory_watchers').catch(() => {})
    }
  }, [watchRoots, watchRootsKey, enqueueChangedPaths, clearPendingRefresh])
}

export function useDirectoryWatcher({
  documentRootPath = '',
  documentRootPaths,
  onFilesChanged,
  debounceMs = DIRECTORY_WATCHER_DEBOUNCE_MS,
  filterChangedPaths,
}: UseDirectoryWatcherOptions) {
  const watchRoots = useMemo(() => watchRootsFromOptions(documentRootPath, documentRootPaths), [documentRootPath, documentRootPaths])
  const watchRootsKey = watchRootsKeyFor(watchRoots)
  const pendingRefresh = usePendingDocumentRefresh({
    onFilesChanged,
    filterChangedPaths,
    debounceMs,
  })

  useNativeDirectoryWatcher({
    watchRoots,
    watchRootsKey,
    enqueueChangedPaths: pendingRefresh.enqueueChangedPaths,
    clearPendingRefresh: pendingRefresh.clearPendingRefresh,
  })
}
