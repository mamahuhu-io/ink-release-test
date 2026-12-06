import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import {
  useTabManagement,
  prefetchDocumentContent,
  cacheDocumentContent,
  clearPrefetchCache,
  DOCUMENT_CONTENT_CACHE_MAX_BYTES,
  DOCUMENT_CONTENT_ENTRY_MAX_BYTES,
  DOCUMENT_CONTENT_PREFETCH_CONCURRENCY,
} from './useTabManagement'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn().mockResolvedValue('# Mock content'),
}))

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/vault/note/test.md',
  filename: 'test.md',
  title: 'Test Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: 'Active',
  archived: false,
  modifiedAt: 1700000000,
  createdAt: 1700000000,
  fileSize: 100,
  snippet: '',
  wordCount: 0,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  template: null, sort: null,
  outgoingLinks: [],
  ...overrides,
})

type HookState = { current: ReturnType<typeof useTabManagement> }

async function selectDocument(result: HookState, overrides: Partial<FileEntry>) {
  await act(async () => {
    await result.current.handleSelectDocument(makeEntry(overrides))
  })
}

async function prefetchResolvedContent(path: string, content: string, entry?: FileEntry) {
  mockDocumentContent({ [path]: content })
  prefetchDocumentContent(entry ?? path)
  await vi.waitFor(() => expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1))
  return mockInvoke
}

function mockDocumentContent(contentByPath: Record<string, string>) {
  const contents = new Map(Object.entries(contentByPath))
  vi.mocked(mockInvoke).mockImplementation((cmd: string, args?: Record<string, unknown>) => {
    const path = typeof args?.path === 'string' ? args.path : ''
    const content = contents.get(path) ?? '# Mock content'
    if (cmd === 'validate_document_source') {
      return Promise.resolve(content === args?.content)
    }
    return Promise.resolve(content)
  })
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function makeAsciiContent(byteCount: number): string {
  return 'x'.repeat(byteCount)
}

function seedCacheBeyondByteLimit() {
  const cachedContent = makeAsciiContent(Math.floor(DOCUMENT_CONTENT_ENTRY_MAX_BYTES * 0.9))
  const cachedPaths = Array.from(
    { length: Math.floor(DOCUMENT_CONTENT_CACHE_MAX_BYTES / cachedContent.length) + 2 },
    (_, index) => `/vault/note/cached-${index + 1}.md`,
  )

  for (const path of cachedPaths) {
    cacheDocumentContent(path, cachedContent)
  }

  return {
    cachedContent,
    oldestPath: cachedPaths[0],
    newestPath: cachedPaths[cachedPaths.length - 1],
  }
}

describe('useTabManagement prefetch', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    clearPrefetchCache()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(mockInvoke).mockResolvedValue('# Mock content')
    window.history.replaceState({}, '', '/')
  })

  describe('content prefetch cache', () => {
    it('prefetch validates cached content against disk before reuse', async () => {
      const mockInvoke = await prefetchResolvedContent('/vault/note/pre.md', '# Prefetched content')

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/pre.md', title: 'Pre' })

      expect(result.current.tabs[0].content).toBe('# Prefetched content')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
      expect(vi.mocked(mockInvoke)).toHaveBeenLastCalledWith('validate_document_source', {
        path: '/vault/note/pre.md',
        content: '# Prefetched content',
      })
    })

    it('uses identity-matched prefetched content without re-reading the file', async () => {
      const entry = makeEntry({
        path: '/vault/note/pre.md',
        modifiedAt: 1700000001,
        fileSize: 19,
      })
      const mockInvoke = await prefetchResolvedContent(entry.path, '# Prefetched content', entry)

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, entry)

      expect(result.current.tabs[0].content).toBe('# Prefetched content')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1)
    })

    it('does not paint cached content until freshness validation passes', async () => {
      const freshness = createDeferred<boolean>()
      cacheDocumentContent('/vault/note/stale.md', '# Stale cached content')
      vi.mocked(mockInvoke).mockImplementation((cmd: string) => {
        if (cmd === 'validate_document_source') return freshness.promise
        return Promise.resolve('# Fresh disk content')
      })

      const { result } = renderHook(() => useTabManagement())
      act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: '/vault/note/stale.md', title: 'Stale' }))
      })

      expect(result.current.activeTabPath).toBe('/vault/note/stale.md')
      expect(result.current.tabs).toEqual([])

      await act(async () => {
        freshness.resolve(false)
        await Promise.resolve()
      })

      await vi.waitFor(() => {
        expect(result.current.tabs[0].content).toBe('# Fresh disk content')
      })
    })

    it('clearPrefetchCache prevents stale content from being served', async () => {
      const mockInvoke = await prefetchResolvedContent('/vault/note/stale.md', '# Stale')

      clearPrefetchCache()
      mockDocumentContent({ '/vault/note/stale.md': '# Fresh' })

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/stale.md', title: 'Stale' })

      expect(result.current.tabs[0].content).toBe('# Fresh')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
    })

    it('deduplicates concurrent prefetch requests for same path', async () => {
      vi.mocked(mockInvoke).mockResolvedValue('# Content')

      prefetchDocumentContent('/vault/note/dup.md')
      prefetchDocumentContent('/vault/note/dup.md')
      prefetchDocumentContent('/vault/note/dup.md')

      await vi.waitFor(() => expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1))
    })

    it('limits concurrent background prefetch reads', async () => {
      const pendingReads = new Map<string, { promise: Promise<string>; resolve: (value: string) => void }>()
      let activeReads = 0
      let maxActiveReads = 0
      vi.mocked(mockInvoke).mockImplementation((_cmd: string, args?: Record<string, unknown>) => {
        const path = typeof args?.path === 'string' ? args.path : ''
        const deferred = createDeferred<string>()
        pendingReads.set(path, deferred)
        activeReads += 1
        maxActiveReads = Math.max(maxActiveReads, activeReads)
        return deferred.promise.finally(() => {
          activeReads -= 1
        })
      })

      const paths = Array.from({ length: DOCUMENT_CONTENT_PREFETCH_CONCURRENCY + 3 }, (_, index) => `/vault/note/pre-${index}.md`)
      for (const path of paths) prefetchDocumentContent(path)

      await vi.waitFor(() => {
        expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY)
      })
      expect(maxActiveReads).toBe(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY)

      await act(async () => {
        pendingReads.get(paths[0])?.resolve('# First')
        await Promise.resolve()
      })

      await vi.waitFor(() => {
        expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY + 1)
      })
      expect(maxActiveReads).toBe(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY)

      await act(async () => {
        for (const deferred of pendingReads.values()) deferred.resolve('# Done')
        await Promise.resolve()
      })
      await vi.waitFor(() => {
        expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(paths.length)
      })
      await act(async () => {
        for (const deferred of pendingReads.values()) deferred.resolve('# Done')
        await Promise.resolve()
      })
    })

    it('promotes a queued prefetch when the note is opened', async () => {
      const pendingReads = new Map<string, { promise: Promise<string>; resolve: (value: string) => void }>()
      vi.mocked(mockInvoke).mockImplementation((_cmd: string, args?: Record<string, unknown>) => {
        const path = typeof args?.path === 'string' ? args.path : ''
        const deferred = createDeferred<string>()
        pendingReads.set(path, deferred)
        return deferred.promise
      })

      const paths = Array.from({ length: DOCUMENT_CONTENT_PREFETCH_CONCURRENCY + 1 }, (_, index) => `/vault/note/promote-${index}.md`)
      for (const path of paths) prefetchDocumentContent(path)

      await vi.waitFor(() => {
        expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY)
      })

      const queuedPath = paths.at(DOCUMENT_CONTENT_PREFETCH_CONCURRENCY)
      const { result } = renderHook(() => useTabManagement())
      await act(async () => {
        void result.current.handleSelectDocument(makeEntry({ path: queuedPath, title: 'Queued' }))
        await Promise.resolve()
      })

      await vi.waitFor(() => {
        expect(pendingReads.has(queuedPath)).toBe(true)
      })

      await act(async () => {
        pendingReads.get(queuedPath)?.resolve('# Queued content')
        await Promise.resolve()
      })

      expect(result.current.tabs[0].content).toBe('# Queued content')

      await act(async () => {
        for (const [path, deferred] of pendingReads) {
          if (path !== queuedPath) deferred.resolve('# Done')
        }
        await Promise.resolve()
      })
    })

    it('swallows no-active-document root prefetch failures and lets a later open recover', async () => {
      vi.mocked(mockInvoke)
        .mockRejectedValueOnce(new Error('ink:i18n-error:{"key":"native.error.noDocumentFolder"}'))
        .mockResolvedValueOnce('# Recovered content')

      prefetchDocumentContent('/vault/note/recovered.md')
      await vi.waitFor(() => expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1))
      await Promise.resolve()
      await Promise.resolve()

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/recovered.md', title: 'Recovered' })

      expect(result.current.tabs[0].content).toBe('# Recovered content')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
    })

    it('serves refreshed cached content after a save replaces stale prefetched data', async () => {
      const mockInvoke = await prefetchResolvedContent('/vault/note/saved.md', '# Stale prefetched content')
      mockDocumentContent({ '/vault/note/saved.md': '# Persisted content' })

      cacheDocumentContent('/vault/note/saved.md', '# Persisted content')

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/saved.md', title: 'Saved' })

      expect(result.current.tabs[0].content).toBe('# Persisted content')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
    })

    it('activates a warmed note after validating cached content', async () => {
      const deferred = createDeferred<boolean>()
      vi.mocked(mockInvoke).mockImplementation((cmd: string) => {
        if (cmd === 'validate_document_source') return deferred.promise
        return Promise.resolve('# Warm content')
      })
      cacheDocumentContent('/vault/note/warm.md', '# Warm content')

      const { result } = renderHook(() => useTabManagement())

      act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: '/vault/note/warm.md', title: 'Warm' }))
      })

      expect(result.current.activeTabPath).toBe('/vault/note/warm.md')
      expect(result.current.tabs).toEqual([])
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1)

      await act(async () => {
        deferred.resolve(true)
        await Promise.resolve()
      })

      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe('# Warm content')
    })

    it('does not retain oversized notes in the prefetch cache', async () => {
      const largeContent = makeAsciiContent(DOCUMENT_CONTENT_ENTRY_MAX_BYTES + 1)
      const mockInvoke = await prefetchResolvedContent('/vault/note/oversized.md', largeContent)
      const deferred = createDeferred<string>()
      vi.mocked(mockInvoke).mockImplementationOnce(() => deferred.promise)

      const { result } = renderHook(() => useTabManagement())

      act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: '/vault/note/oversized.md', title: 'Oversized' }))
      })

      expect(result.current.activeTabPath).toBe('/vault/note/oversized.md')
      expect(result.current.tabs).toEqual([])
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)

      await act(async () => {
        deferred.resolve(largeContent)
        await Promise.resolve()
      })

      expect(result.current.tabs[0].content).toBe(largeContent)
    })

    it('evicts the oldest cached notes when retained bytes exceed the cache budget', async () => {
      const { cachedContent, oldestPath } = seedCacheBeyondByteLimit()
      const deferred = createDeferred<string>()
      vi.mocked(mockInvoke).mockImplementationOnce(() => deferred.promise)

      const { result } = renderHook(() => useTabManagement())

      act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: oldestPath, title: 'Oldest cached note' }))
      })

      expect(result.current.activeTabPath).toBe(oldestPath)
      expect(result.current.tabs).toEqual([])

      await act(async () => {
        deferred.resolve(cachedContent)
        await Promise.resolve()
      })

      expect(result.current.tabs[0].content).toBe(cachedContent)
    })

    it('keeps the newest cached notes warm when trimming to the byte budget', async () => {
      const { cachedContent, newestPath } = seedCacheBeyondByteLimit()
      const deferred = createDeferred<boolean>()
      vi.mocked(mockInvoke).mockImplementation((cmd: string) => {
        if (cmd === 'validate_document_source') return deferred.promise
        return Promise.resolve(cachedContent)
      })

      const { result } = renderHook(() => useTabManagement())

      act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: newestPath, title: 'Newest cached note' }))
      })

      expect(result.current.activeTabPath).toBe(newestPath)
      expect(result.current.tabs).toEqual([])

      await act(async () => {
        deferred.resolve(true)
        await Promise.resolve()
      })

      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe(cachedContent)
    })

    it('reuses cached content when reopening a recently loaded note', async () => {
      mockDocumentContent({
        '/vault/a.md': '# A content',
        '/vault/b.md': '# B content',
      })

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })
      await selectDocument(result, { path: '/vault/b.md', title: 'B' })
      await selectDocument(result, { path: '/vault/a.md', title: 'A again' })

      expect(result.current.tabs[0].entry.path).toBe('/vault/a.md')
      expect(result.current.tabs[0].content).toBe('# A content')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
    })

    it('refreshes an already-open clean note when cached content is stale on disk', async () => {
      mockDocumentContent({ '/vault/a.md': '# Original content' })

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      mockDocumentContent({ '/vault/a.md': '# External edit' })
      await selectDocument(result, {
        path: '/vault/a.md',
        title: 'A',
        modifiedAt: 1700000001,
        fileSize: 15,
      })

      expect(result.current.tabs[0].entry.path).toBe('/vault/a.md')
      expect(result.current.tabs[0].content).toBe('# External edit')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(3)
      expect(vi.mocked(mockInvoke)).toHaveBeenNthCalledWith(2, 'validate_document_source', {
        path: '/vault/a.md',
        content: '# Original content',
      })
    })

    it('falls back instead of reopening cached content when the note file disappeared', async () => {
      vi.mocked(mockInvoke)
        .mockResolvedValueOnce('# Other note')
        .mockRejectedValueOnce(new Error('File does not exist: /vault/note/missing-cached.md'))
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      cacheDocumentContent('/vault/note/missing-cached.md', '# Cached but stale')
      const onMissingDocumentPath = vi.fn()

      const { result } = renderHook(() => useTabManagement({ onMissingDocumentPath }))
      await selectDocument(result, { path: '/vault/other.md', title: 'Other' })
      await selectDocument(result, { path: '/vault/note/missing-cached.md', title: 'Missing cached' })

      expect(result.current.tabs).toEqual([])
      expect(result.current.activeTabPath).toBeNull()
      expect(onMissingDocumentPath).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/vault/note/missing-cached.md', title: 'Missing cached' }),
        expect.any(Error),
      )
      warnSpy.mockRestore()
    })

    it('deduplicates a late prefetch after note opening already started', async () => {
      let resolveContent!: (value: string) => void
      vi.mocked(mockInvoke).mockImplementationOnce(
        () => new Promise<string>((resolve) => { resolveContent = resolve }),
      )

      const { result } = renderHook(() => useTabManagement())

      await act(async () => {
        void result.current.handleSelectDocument(makeEntry({ path: '/vault/note/rapid.md', title: 'Rapid' }))
        prefetchDocumentContent('/vault/note/rapid.md')
        await Promise.resolve()
      })

      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(1)

      await act(async () => {
        resolveContent('# Rapid content')
        await Promise.resolve()
      })

      expect(result.current.tabs[0].content).toBe('# Rapid content')
    })
  })
})
