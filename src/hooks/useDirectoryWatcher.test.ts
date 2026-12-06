import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DOCUMENT_FILES_CHANGED_EVENT,
  DIRECTORY_WATCHER_DEBOUNCE_MS,
  INTERNAL_WRITE_SUPPRESSION_MS,
  normalizeWatchPath,
  resolveChangedPath,
  useRecentDocumentWrites,
  useDirectoryWatcher,
} from './useDirectoryWatcher'

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  listen: vi.fn(),
  listener: undefined as ((event: { payload: { documentRootPath: string; paths: string[] } }) => void) | undefined,
  unlisten: vi.fn(),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: mocks.listen,
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: mocks.isTauri,
}))

function emitDocumentFilesChanged(payload: { documentRootPath: string; paths: string[] }) {
  act(() => {
    mocks.listener?.({ payload })
  })
}

async function flushWatcherDebounce() {
  await act(async () => {
    vi.advanceTimersByTime(DIRECTORY_WATCHER_DEBOUNCE_MS)
    await Promise.resolve()
  })
}

async function settleWatcherSubscription() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

type RecentWritesProps = {
  documentRootPath: string
  documentRootPaths?: string[]
}

type WatcherBatchScenario = {
  events: Array<{ documentRootPath: string; paths: string[] }>
  expectedPaths: string[]
  documentRootPath: string
  documentRootPaths?: string[]
}

async function expectBatchedDocumentChanges(scenario: WatcherBatchScenario) {
  const onFilesChanged = vi.fn()
  renderHook(() => useDirectoryWatcher({
    documentRootPath: scenario.documentRootPath,
    documentRootPaths: scenario.documentRootPaths,
    onFilesChanged,
  }))

  await settleWatcherSubscription()
  expect(mocks.listener).toBeDefined()

  for (const event of scenario.events) {
    emitDocumentFilesChanged(event)
  }

  expect(onFilesChanged).not.toHaveBeenCalled()
  await flushWatcherDebounce()

  expect(onFilesChanged).toHaveBeenCalledWith(scenario.expectedPaths)
}

describe('watch path helpers', () => {
  it('normalizes slashes and private tmp aliases', () => {
    expect(normalizeWatchPath('/private/tmp/documents//')).toBe('/tmp/documents')
    expect(normalizeWatchPath('C:\\Users\\Luca\\Documents')).toBe('C:/Users/Luca/Documents')
  })

  it('normalizes native Windows extended paths while preserving filesystem roots', () => {
    expect(normalizeWatchPath('\\\\?\\C:\\Users\\Writer\\Documents')).toBe('C:/Users/Writer/Documents')
    expect(normalizeWatchPath('\\\\?\\UNC\\server\\share\\notes')).toBe('//server/share/notes')
    expect(normalizeWatchPath('/')).toBe('/')
    expect(normalizeWatchPath('C:/')).toBe('C:/')
  })

  it('resolves relative watcher paths against the active directory', () => {
    expect(resolveChangedPath({ path: 'notes/day.md', documentRootPath: '/documents' })).toBe('/documents/notes/day.md')
    expect(resolveChangedPath({ path: '/documents/notes/day.md', documentRootPath: '/documents' })).toBe('/documents/notes/day.md')
    expect(resolveChangedPath({ path: 'day.md', documentRootPath: '/' })).toBe('/day.md')
    expect(resolveChangedPath({ path: 'day.md', documentRootPath: 'C:/' })).toBe('C:/day.md')
  })
})

describe('useRecentDocumentWrites', () => {
  it('filters recent app-owned writes but keeps later external changes', () => {
    let now = 1000
    const { result } = renderHook(() => useRecentDocumentWrites({ documentRootPath: '/documents', now: () => now }))

    act(() => {
      result.current.markInternalWrite('/documents/notes/self.md')
    })

    expect(result.current.filterExternalPaths([
      '/documents/notes/self.md',
      '/documents/notes/external.md',
    ])).toEqual(['/documents/notes/external.md'])

    now += 5000
    expect(result.current.filterExternalPaths(['/documents/notes/self.md'])).toEqual(['/documents/notes/self.md'])
  })

  it('filters recent app-owned writes across mounted document roots', () => {
    const { result } = renderHook(() => useRecentDocumentWrites({
      documentRootPath: '/documents-a',
      documentRootPaths: ['/documents-a', '/documents-b'],
      now: () => 1000,
    }))

    act(() => {
      result.current.markInternalWrite('/documents-b/notes/self.md')
    })

    expect(result.current.filterExternalPaths([
      '/documents-a/notes/external.md',
      '/documents-b/notes/self.md',
    ])).toEqual(['/documents-a/notes/external.md'])
  })

  it('filters recent app-owned writes for tilde-mounted document roots', () => {
    const { result } = renderHook(() => useRecentDocumentWrites({
      documentRootPath: '/Users/luca/Workspace/laputa',
      documentRootPaths: ['/Users/luca/Workspace/laputa', '~/Workspace/refactoring-documents'],
      now: () => 1000,
    }))

    act(() => {
      result.current.markInternalWrite('/Users/luca/Workspace/refactoring-documents/notes/self.md')
    })

    expect(result.current.filterExternalPaths([
      '/Users/luca/Workspace/laputa/notes/external.md',
      '/Users/luca/Workspace/refactoring-documents/notes/self.md',
    ])).toEqual(['/Users/luca/Workspace/laputa/notes/external.md'])
  })

  it.each([
    {
      description: 'the active directory changes',
      initialProps: { documentRootPath: '/documents-a' },
      markedPath: '/documents-a/note.md',
      nextProps: { documentRootPath: '/documents-b' },
      expectedPath: '/documents-a/note.md',
    },
    {
      description: 'the mounted document root set changes',
      initialProps: { documentRootPath: '/documents-a', documentRootPaths: ['/documents-a', '/documents-b'] },
      markedPath: '/documents-b/note.md',
      nextProps: { documentRootPath: '/documents-a', documentRootPaths: ['/documents-a'] },
      expectedPath: '/documents-b/note.md',
    },
  ])('clears recent writes when $description', ({ initialProps, markedPath, nextProps, expectedPath }) => {
    const { result, rerender } = renderHook(
      ({ documentRootPath, documentRootPaths }: RecentWritesProps) => useRecentDocumentWrites({ documentRootPath, documentRootPaths, now: () => 1000 }),
      { initialProps },
    )

    act(() => {
      result.current.markInternalWrite(markedPath)
    })
    rerender(nextProps)

    expect(result.current.filterExternalPaths([expectedPath])).toEqual([expectedPath])
  })
})

describe('useDirectoryWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.invoke.mockReset()
    mocks.isTauri.mockReset()
    mocks.listen.mockReset()
    mocks.unlisten.mockReset()
    mocks.listener = undefined
    mocks.isTauri.mockReturnValue(true)
    mocks.invoke.mockResolvedValue(undefined)
    mocks.listen.mockImplementation((_event: string, listener: typeof mocks.listener) => {
      mocks.listener = listener
      return Promise.resolve(mocks.unlisten)
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not start a watcher outside Tauri', () => {
    mocks.isTauri.mockReturnValue(false)

    renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents',
      onFilesChanged: vi.fn(),
    }))

    expect(mocks.invoke).not.toHaveBeenCalled()
    expect(mocks.listen).not.toHaveBeenCalled()
  })

  it('starts, subscribes, and stops the native watcher', async () => {
    const { unmount } = renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents',
      onFilesChanged: vi.fn(),
    }))

    await settleWatcherSubscription()
    expect(mocks.listen).toHaveBeenCalledWith(DOCUMENT_FILES_CHANGED_EVENT, expect.any(Function))
    expect(mocks.invoke).toHaveBeenCalledWith('start_directory_watcher', { path: '/documents' })

    unmount()

    await settleWatcherSubscription()
    expect(mocks.unlisten).toHaveBeenCalledOnce()
    expect(mocks.invoke).toHaveBeenCalledWith('stop_directory_watchers')
  })

  it('starts a native watcher for every mounted document root', async () => {
    renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents-a',
      documentRootPaths: ['/documents-a', '/documents-b', '/documents-a/'],
      onFilesChanged: vi.fn(),
    }))

    await settleWatcherSubscription()
    expect(mocks.listen).toHaveBeenCalledWith(DOCUMENT_FILES_CHANGED_EVENT, expect.any(Function))
    expect(mocks.invoke).toHaveBeenCalledWith('start_directory_watcher', { path: '/documents-a' })
    expect(mocks.invoke).toHaveBeenCalledWith('start_directory_watcher', { path: '/documents-b' })
    expect(mocks.invoke.mock.calls.filter(([command]) => command === 'start_directory_watcher')).toHaveLength(2)
  })

  it('swallows stale native watcher unlisten failures and still stops the watcher', async () => {
    mocks.unlisten.mockImplementationOnce(() => {
      throw new TypeError("undefined is not an object (evaluating 'listeners[eventId].handlerId')")
    })

    const { unmount } = renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents',
      onFilesChanged: vi.fn(),
    }))

    await settleWatcherSubscription()

    expect(() => unmount()).not.toThrow()
    await settleWatcherSubscription()
    expect(mocks.unlisten).toHaveBeenCalledOnce()
    expect(mocks.invoke).toHaveBeenCalledWith('stop_directory_watchers')
  })

  it('keeps listener replacement stable when directory paths churn', async () => {
    mocks.unlisten.mockImplementationOnce(() => {
      throw new TypeError("undefined is not an object (evaluating 'listeners[eventId].handlerId')")
    })

    const { rerender } = renderHook(
      ({ documentRootPath }) => useDirectoryWatcher({ documentRootPath, onFilesChanged: vi.fn() }),
      { initialProps: { documentRootPath: '/documents-a' } },
    )

    await settleWatcherSubscription()

    expect(() => rerender({ documentRootPath: '/documents-b' })).not.toThrow()
    await settleWatcherSubscription()

    expect(mocks.listen).toHaveBeenCalledTimes(2)
    expect(mocks.unlisten).toHaveBeenCalledOnce()
    expect(mocks.invoke).toHaveBeenCalledWith('start_directory_watcher', { path: '/documents-a' })
    expect(mocks.invoke).toHaveBeenCalledWith('start_directory_watcher', { path: '/documents-b' })
    expect(mocks.invoke).toHaveBeenCalledWith('stop_directory_watchers')
  })

  it.each([
    {
      description: 'the active directory',
      documentRootPath: '/documents',
      events: [
        { documentRootPath: '/documents', paths: ['notes/a.md'] },
        { documentRootPath: '/documents', paths: ['/documents/notes/b.md'] },
      ],
      expectedPaths: ['/documents/notes/a.md', '/documents/notes/b.md'],
    },
    {
      description: 'every watched document root',
      documentRootPath: '/documents-a',
      documentRootPaths: ['/documents-a', '/documents-b'],
      events: [
        { documentRootPath: '/documents-a', paths: ['notes/a.md'] },
        { documentRootPath: '/documents-b', paths: ['notes/b.md'] },
      ],
      expectedPaths: ['/documents-a/notes/a.md', '/documents-b/notes/b.md'],
    },
  ])('batches changed paths from $description', expectBatchedDocumentChanges)

  it('ignores watcher events for other directories', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({ documentRootPath: '/documents', onFilesChanged }))

    await settleWatcherSubscription()
    expect(mocks.listener).toBeDefined()
    emitDocumentFilesChanged({ documentRootPath: '/other', paths: ['/other/note.md'] })
    await flushWatcherDebounce()

    expect(onFilesChanged).not.toHaveBeenCalled()
  })

  it('deduplicates overlapping root events into one document refresh', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({ documentRootPaths: ['/documents', '/documents/notes'], onFilesChanged }))
    await settleWatcherSubscription()
    emitDocumentFilesChanged({ documentRootPath: '/documents', paths: ['notes/day.md'] })
    emitDocumentFilesChanged({ documentRootPath: '/documents/notes', paths: ['day.md'] })
    await flushWatcherDebounce()
    expect(onFilesChanged).toHaveBeenCalledExactlyOnceWith(['/documents/notes/day.md'])
  })

  it('accepts document changes when the explicitly selected root is the filesystem root', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({ documentRootPath: '/', onFilesChanged }))
    await settleWatcherSubscription()
    emitDocumentFilesChanged({ documentRootPath: '/', paths: ['/documents/day.md'] })
    await flushWatcherDebounce()
    expect(onFilesChanged).toHaveBeenCalledWith(['/documents/day.md'])
  })

  it('lets callers suppress app-owned writes before refreshing', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents',
      onFilesChanged,
      filterChangedPaths: (paths) => paths.filter((path) => path.endsWith('external.md')),
    }))

    await settleWatcherSubscription()
    expect(mocks.listener).toBeDefined()
    emitDocumentFilesChanged({ documentRootPath: '/documents', paths: ['self.md', 'external.md'] })
    await flushWatcherDebounce()

    expect(onFilesChanged).toHaveBeenCalledWith(['/documents/external.md'])
  })
})


describe('deferred directory reconciliation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.invoke.mockResolvedValue(undefined)
    mocks.isTauri.mockReturnValue(true)
    mocks.listen.mockImplementation((_event, listener) => {
      mocks.listener = listener
      return Promise.resolve(mocks.unlisten)
    })
  })
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.clearAllMocks() })

  it('reconciles suppressed paths after the write window so external edits cannot disappear', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents', onFilesChanged, filterChangedPaths: () => [],
    }))
    await settleWatcherSubscription()
    emitDocumentFilesChanged({ documentRootPath: '/documents', paths: ['note.md'] })
    await flushWatcherDebounce()
    expect(onFilesChanged).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(INTERNAL_WRITE_SUPPRESSION_MS); await Promise.resolve() })
    expect(onFilesChanged).toHaveBeenCalledExactlyOnceWith(['/documents/note.md'])
  })

  it('coalesces suppressed writes without delaying unrelated external changes', async () => {
    const onFilesChanged = vi.fn()
    renderHook(() => useDirectoryWatcher({
      documentRootPath: '/documents', onFilesChanged,
      filterChangedPaths: paths => paths.filter(path => path.endsWith('external.md')),
    }))
    await settleWatcherSubscription()
    for (let index = 0; index < 2; index += 1) {
      emitDocumentFilesChanged({ documentRootPath: '/documents', paths: ['self.md', 'external.md'] })
      await flushWatcherDebounce()
    }
    expect(onFilesChanged.mock.calls).toEqual([[['/documents/external.md']], [['/documents/external.md']]])
    await act(async () => { vi.advanceTimersByTime(INTERNAL_WRITE_SUPPRESSION_MS); await Promise.resolve() })
    expect(onFilesChanged).toHaveBeenLastCalledWith(['/documents/self.md'])
    expect(onFilesChanged).toHaveBeenCalledTimes(3)
  })

  it.each(['unmount', 'switch root'] as const)('cancels delayed refreshes on %s', async action => {
    const onFilesChanged = vi.fn()
    const { unmount, rerender } = renderHook(({ root }) => useDirectoryWatcher({
      documentRootPath: root, onFilesChanged, filterChangedPaths: () => [],
    }), { initialProps: { root: '/documents' } })
    await settleWatcherSubscription()
    emitDocumentFilesChanged({ documentRootPath: '/documents', paths: ['note.md'] })
    await flushWatcherDebounce()
    if (action === 'unmount') unmount()
    else rerender({ root: '/other' })
    await act(async () => { vi.advanceTimersByTime(INTERNAL_WRITE_SUPPRESSION_MS); await Promise.resolve() })
    expect(onFilesChanged).not.toHaveBeenCalled()
  })
})
