import type { FilePath } from '../utils/filePathIdentity'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { workspacePathForEntry } from '../utils/workspaces'
import { markDocumentOpenTrace } from '../utils/documentOpenPerformance'
import { errorMessage, isDocumentRootUnavailableError } from '../utils/documentAccessErrors'
import { getDocumentWindowParams, isDocumentWindow } from '../utils/windowMode'


export interface DocumentContentIdentity {
  modifiedAt: number | null
  fileSize: number | null
}

export interface DocumentContentCacheEntry {
  path: FilePath
  promise: Promise<string>
  value: string | null
  byteSize: number
  identity: DocumentContentIdentity | null
  documentRootPath?: string
  parsedBlockPreload: boolean
  parsedBlockPreloadNotified: boolean
  requestState?: DocumentContentRequestState
  startRequest?: () => void
  cancelRequest?: () => void
}

export interface DocumentContentResolvedEvent {
  entry: FileEntry | null
  path: FilePath
  content: string
  parsedBlockPreload: boolean
}

export interface DocumentContentRequestOptions {
  parsedBlockPreload?: boolean
}

type DocumentContentResolvedListener = (event: DocumentContentResolvedEvent) => void
type DocumentContentRequestState = 'queued' | 'running' | 'settled' | 'canceled'
type DocumentContentRequestMode = 'foreground' | 'prefetch'

const prefetchCache = new Map<string, DocumentContentCacheEntry>()
const prefetchQueue: DocumentContentCacheEntry[] = []
const resolvedListeners = new Set<DocumentContentResolvedListener>()
const contentSizeEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null

export const DOCUMENT_CONTENT_CACHE_LIMIT = 24
export const DOCUMENT_CONTENT_ENTRY_MAX_BYTES = 1024 * 1024
export const DOCUMENT_CONTENT_CACHE_MAX_BYTES = 8 * 1024 * 1024
export const DOCUMENT_CONTENT_PREFETCH_CONCURRENCY = 4
const DOCUMENT_CONTENT_REQUEST_CANCELED = 'Note content request canceled'
const DOCUMENT_CONTENT_LOAD_RETRY_DELAYS_MS = [120, 320, 800] as const

let activePrefetchRequests = 0

export function subscribeDocumentContentResolved(listener: DocumentContentResolvedListener): () => void {
  resolvedListeners.add(listener)
  return () => resolvedListeners.delete(listener)
}

function emitDocumentContentResolved(event: DocumentContentResolvedEvent): void {
  for (const listener of resolvedListeners) {
    try {
      listener(event)
    } catch (error) {
      console.warn('Note content cache listener failed:', error)
    }
  }
}

function shouldRequestParsedBlockPreload(options?: DocumentContentRequestOptions): boolean {
  return options?.parsedBlockPreload ?? true
}

function measureDocumentContentBytes(content: string): number {
  return contentSizeEncoder ? contentSizeEncoder.encode(content).byteLength : content.length
}

function documentContentIdentity(entry: FileEntry): DocumentContentIdentity {
  return {
    modifiedAt: entry.modifiedAt,
    fileSize: entry.fileSize,
  }
}

function isCompleteIdentity(identity: DocumentContentIdentity | null): identity is DocumentContentIdentity {
  return identity !== null && identity.modifiedAt !== null && identity.fileSize !== null
}

function sameIdentity(left: DocumentContentIdentity | null, right: DocumentContentIdentity | null): boolean {
  return isCompleteIdentity(left)
    && isCompleteIdentity(right)
    && left.modifiedAt === right.modifiedAt
    && left.fileSize === right.fileSize
}

function targetPath(target: string | FileEntry): FilePath {
  return typeof target === 'string' ? target : target.path
}

function targetEntry(target: string | FileEntry): FileEntry | null {
  return typeof target === 'string' ? null : target
}

function targetDocumentRootPath(target: string | FileEntry): string | undefined {
  const entry = targetEntry(target)
  return entry ? workspacePathForEntry(entry) : undefined
}

function targetIdentity(target: string | FileEntry): DocumentContentIdentity | null {
  const entry = targetEntry(target)
  return entry ? documentContentIdentity(entry) : null
}

function getRetainedPrefetchCacheBytes(): number {
  let totalBytes = 0
  for (const entry of prefetchCache.values()) totalBytes += entry.byteSize
  return totalBytes
}

function dropOldestPrefetchEntry(): void {
  const oldestPath = prefetchCache.keys().next().value
  if (!oldestPath) return
  const entry = prefetchCache.get(oldestPath)
  entry?.cancelRequest?.()
  prefetchCache.delete(oldestPath)
}

function trimPrefetchCache(): void {
  while (
    prefetchCache.size > DOCUMENT_CONTENT_CACHE_LIMIT
    || getRetainedPrefetchCacheBytes() > DOCUMENT_CONTENT_CACHE_MAX_BYTES
  ) {
    if (prefetchCache.size === 0) return
    dropOldestPrefetchEntry()
  }
}

function rememberDocumentContent(entry: DocumentContentCacheEntry): DocumentContentCacheEntry {
  const { path } = entry
  const existing = prefetchCache.get(path)
  if (existing && existing !== entry) {
    removeQueuedPrefetch(existing)
    existing.cancelRequest?.()
    prefetchCache.delete(path)
  } else if (existing) {
    prefetchCache.delete(path)
  }
  prefetchCache.set(path, entry)
  trimPrefetchCache()
  return entry
}

function retainResolvedDocumentContent(entry: DocumentContentCacheEntry, content: string, sourceEntry: FileEntry | null): void {
  if (prefetchCache.get(entry.path) !== entry) return
  const byteSize = measureDocumentContentBytes(content)
  if (byteSize > DOCUMENT_CONTENT_ENTRY_MAX_BYTES) {
    prefetchCache.delete(entry.path)
    return
  }

  entry.value = content
  entry.byteSize = byteSize
  rememberDocumentContent(entry)
  if (entry.parsedBlockPreload) entry.parsedBlockPreloadNotified = true
  emitDocumentContentResolved({
    entry: sourceEntry,
    path: entry.path,
    content,
    parsedBlockPreload: entry.parsedBlockPreload,
  })
}

function getDocumentSourceCommandPayload(path: string, documentRootPath?: string): { path: string; documentRootPath?: string } {
  if (documentRootPath) return { path, documentRootPath: documentRootPath }
  if (!isDocumentWindow()) return { path }

  const documentWindowParams = getDocumentWindowParams()
  return documentWindowParams ? { path, documentRootPath: documentWindowParams.documentRootPath } : { path }
}

function runGetDocumentContentCommand(path: string, documentRootPath?: string): Promise<string> {
  const commandPayload = getDocumentSourceCommandPayload(path, documentRootPath)
  return isTauri()
    ? invoke<string>('read_document_source', commandPayload)
    : mockInvoke<string>('read_document_source', commandPayload)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isMissingDocumentContentError(error: unknown): boolean {
  return /does not exist|not found|enoent/i.test(errorMessage(error))
}

function isRetryableDocumentContentLoadError(error: unknown): boolean {
  return !isDocumentRootUnavailableError(error)
    && !isMissingDocumentContentError(error)
    && !isUnreadableDocumentContentError(error)
}

async function runGetDocumentContentCommandWithRetry(
  path: string,
  documentRootPath?: string,
  retryDelays: readonly number[] = DOCUMENT_CONTENT_LOAD_RETRY_DELAYS_MS,
): Promise<string> {
  try {
    return await runGetDocumentContentCommand(path, documentRootPath)
  } catch (err) {
    const [retryDelay, ...remainingDelays] = retryDelays
    if (!isRetryableDocumentContentLoadError(err) || retryDelay === undefined) throw err
    await delay(retryDelay)
    return runGetDocumentContentCommandWithRetry(path, documentRootPath, remainingDelays)
  }
}

function getDocumentSourceValidationPayload(path: string, content: string, documentRootPath?: string): { path: string; content: string; documentRootPath?: string } {
  return { ...getDocumentSourceCommandPayload(path, documentRootPath), content }
}

function shouldReuseExistingRequest(
  existing: DocumentContentCacheEntry,
  identity: DocumentContentIdentity | null,
  documentRootPath?: string,
): boolean {
  if (existing.documentRootPath !== documentRootPath) return false
  if (!isCompleteIdentity(identity) || !isCompleteIdentity(existing.identity)) return true
  return sameIdentity(existing.identity, identity)
}

function markRequestSettled(entry: DocumentContentCacheEntry, state: Extract<DocumentContentRequestState, 'settled' | 'canceled'>): void {
  entry.requestState = state
  entry.startRequest = undefined
  entry.cancelRequest = undefined
}

function requestParsedBlockPreload(entry: DocumentContentCacheEntry, sourceEntry: FileEntry | null): void {
  entry.parsedBlockPreload = true
  if (entry.value === null || entry.parsedBlockPreloadNotified) return

  entry.parsedBlockPreloadNotified = true
  emitDocumentContentResolved({
    entry: sourceEntry,
    path: entry.path,
    content: entry.value,
    parsedBlockPreload: true,
  })
}

function createDocumentContentRequest(target: string | FileEntry, options?: DocumentContentRequestOptions): DocumentContentCacheEntry {
  const path = targetPath(target)
  const sourceEntry = targetEntry(target)
  const documentRootPath = targetDocumentRootPath(target)
  const identity = targetIdentity(target)
  const parsedBlockPreload = shouldRequestParsedBlockPreload(options)
  const cacheEntry: DocumentContentCacheEntry = {
    path,
    promise: Promise.resolve(''),
    value: null,
    byteSize: 0,
    identity,
    documentRootPath,
    parsedBlockPreload,
    parsedBlockPreloadNotified: false,
    requestState: 'queued',
  }
  let started = false
  let settled = false
  let startRequest: () => void = () => {}
  let cancelRequest: () => void = () => {}
  const promise = new Promise<string>((resolve, reject) => {
    startRequest = () => {
      if (started || settled) return
      started = true
      cacheEntry.requestState = 'running'
      runGetDocumentContentCommandWithRetry(path, documentRootPath)
        .then((content) => {
          settled = true
          markRequestSettled(cacheEntry, 'settled')
          retainResolvedDocumentContent(cacheEntry, content, sourceEntry)
          resolve(content)
        })
        .catch((err) => {
          settled = true
          markRequestSettled(cacheEntry, 'settled')
          if (prefetchCache.get(path) === cacheEntry) prefetchCache.delete(path)
          reject(err)
        })
    }

    cancelRequest = () => {
      if (started || settled) return
      settled = true
      markRequestSettled(cacheEntry, 'canceled')
      reject(new Error(DOCUMENT_CONTENT_REQUEST_CANCELED))
    }
  })

  cacheEntry.promise = promise
  cacheEntry.startRequest = startRequest
  cacheEntry.cancelRequest = cancelRequest
  return cacheEntry
}

function removeQueuedPrefetch(entry: DocumentContentCacheEntry): void {
  const index = prefetchQueue.indexOf(entry)
  if (index >= 0) prefetchQueue.splice(index, 1)
}

function startDocumentContentRequestNow(entry: DocumentContentCacheEntry): void {
  removeQueuedPrefetch(entry)
  entry.startRequest?.()
}

function runQueuedPrefetches(): void {
  while (activePrefetchRequests < DOCUMENT_CONTENT_PREFETCH_CONCURRENCY && prefetchQueue.length > 0) {
    const entry = prefetchQueue.shift()
    if (!entry || prefetchCache.get(entry.path) !== entry || entry.requestState !== 'queued') continue

    activePrefetchRequests += 1
    void entry.promise
      .finally(() => {
        activePrefetchRequests = Math.max(0, activePrefetchRequests - 1)
        runQueuedPrefetches()
      })
      .catch(() => {})
    entry.startRequest?.()
  }
}

function enqueuePrefetchRequest(entry: DocumentContentCacheEntry): void {
  prefetchQueue.push(entry)
  runQueuedPrefetches()
}

function requestDocumentContent(
  target: string | FileEntry,
  mode: DocumentContentRequestMode = 'foreground',
  options?: DocumentContentRequestOptions,
): DocumentContentCacheEntry {
  const cacheEntry = rememberDocumentContent(createDocumentContentRequest(target, options))
  if (mode === 'prefetch') {
    enqueuePrefetchRequest(cacheEntry)
  } else {
    startDocumentContentRequestNow(cacheEntry)
  }
  return cacheEntry
}

export function prefetchDocumentContent(target: string | FileEntry, options?: DocumentContentRequestOptions): void {
  const path = targetPath(target)
  const identity = targetIdentity(target)
  const documentRootPath = targetDocumentRootPath(target)
  const existing = prefetchCache.get(path)
  if (existing && shouldReuseExistingRequest(existing, identity, documentRootPath)) {
    if (shouldRequestParsedBlockPreload(options)) requestParsedBlockPreload(existing, targetEntry(target))
    return
  }

  void requestDocumentContent(target, 'prefetch', options).promise.catch((error) => {
    if (isCanceledDocumentContentRequest(error) || isDocumentRootUnavailableError(error) || isUnreadableDocumentContentError(error)) return
    console.warn('Failed to prefetch document content:', error)
  })
}

export function cacheDocumentContent(
  path: string,
  content: string,
  entry?: FileEntry,
  options?: DocumentContentRequestOptions,
): void {
  const byteSize = measureDocumentContentBytes(content)
  if (byteSize > DOCUMENT_CONTENT_ENTRY_MAX_BYTES) {
    prefetchCache.delete(path)
    return
  }

  const cacheEntry = rememberDocumentContent({
    path,
    promise: Promise.resolve(content),
    value: content,
    byteSize,
    identity: entry ? documentContentIdentity(entry) : null,
    documentRootPath: entry ? workspacePathForEntry(entry) : undefined,
    parsedBlockPreload: shouldRequestParsedBlockPreload(options),
    parsedBlockPreloadNotified: false,
  })
  if (cacheEntry.parsedBlockPreload) cacheEntry.parsedBlockPreloadNotified = true
  emitDocumentContentResolved({
    entry: entry ?? null,
    path,
    content,
    parsedBlockPreload: cacheEntry.parsedBlockPreload,
  })
}

export function clearDocumentContentCache(): void {
  for (const entry of prefetchQueue.splice(0)) entry.cancelRequest?.()
  prefetchCache.clear()
}

export function hasResolvedCachedContent(entry: DocumentContentCacheEntry | null): entry is DocumentContentCacheEntry & { value: string } {
  return !!entry && entry.value !== null
}

export function getCachedDocumentContentEntry(path: string): DocumentContentCacheEntry | null {
  return prefetchCache.get(path) ?? null
}

async function validateCachedDocumentContent(entry: DocumentContentCacheEntry): Promise<boolean> {
  if (entry.value === null) return false
  const payload = getDocumentSourceValidationPayload(entry.path, entry.value, entry.documentRootPath)
  return isTauri()
    ? invoke<boolean>('validate_document_source', payload)
    : mockInvoke<boolean>('validate_document_source', payload)
}

function matchesCachedContentDocumentRoot(entry: FileEntry, cachedEntry: DocumentContentCacheEntry): boolean {
  return cachedEntry.documentRootPath === targetDocumentRootPath(entry)
}

function canTrustCachedContentIdentity(entry: FileEntry, cachedEntry: DocumentContentCacheEntry): boolean {
  return matchesCachedContentDocumentRoot(entry, cachedEntry)
    && sameIdentity(documentContentIdentity(entry), cachedEntry.identity)
}

function canUseExistingContentRequest(target: FileEntry, existing: DocumentContentCacheEntry | undefined, forceFresh: boolean): existing is DocumentContentCacheEntry {
  if (forceFresh || !existing) return false
  return shouldReuseExistingRequest(existing, documentContentIdentity(target), targetDocumentRootPath(target))
}

async function loadDocumentContent(target: FileEntry, forceFresh = false): Promise<string> {
  const existing = prefetchCache.get(target.path)
  if (canUseExistingContentRequest(target, existing, forceFresh)) {
    startDocumentContentRequestNow(existing)
    return existing.promise
  }
  return requestDocumentContent(target).promise
}

async function loadCachedContentIfFresh(entry: FileEntry, cachedEntry: DocumentContentCacheEntry): Promise<string | null> {
  if (cachedEntry.value === null) return null
  if (!matchesCachedContentDocumentRoot(entry, cachedEntry)) {
    prefetchCache.delete(entry.path)
    return null
  }
  if (canTrustCachedContentIdentity(entry, cachedEntry)) {
    rememberDocumentContent(cachedEntry)
    return cachedEntry.value
  }

  markDocumentOpenTrace(entry.path, 'freshnessCheckStart')
  const isFresh = await validateCachedDocumentContent(cachedEntry)
  markDocumentOpenTrace(entry.path, 'freshnessCheckEnd')
  if (isFresh) {
    rememberDocumentContent(cachedEntry)
    return cachedEntry.value
  }
  prefetchCache.delete(entry.path)
  return null
}

export async function loadContentForOpen(options: {
  entry: FileEntry
  forceReload: boolean
  cachedEntry: DocumentContentCacheEntry | null
}): Promise<string> {
  const { entry, forceReload, cachedEntry } = options

  if (!forceReload && hasResolvedCachedContent(cachedEntry)) {
    const cachedContent = await loadCachedContentIfFresh(entry, cachedEntry)
    if (cachedContent !== null) return cachedContent
  }

  return loadDocumentContent(entry, forceReload || hasResolvedCachedContent(cachedEntry))
}

export function isCanceledDocumentContentRequest(error: unknown): boolean {
  return errorMessage(error) === DOCUMENT_CONTENT_REQUEST_CANCELED
}

export function isUnreadableDocumentContentError(error: unknown): boolean {
  return /not valid utf-8 text|invalid utf-8|stream did not contain valid utf-8/i.test(errorMessage(error))
}
