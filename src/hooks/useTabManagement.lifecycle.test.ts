import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { useTabManagement, cacheDocumentContent, clearPrefetchCache } from './useTabManagement'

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

async function replaceActiveDocument(result: HookState, overrides: Partial<FileEntry>) {
  await act(async () => {
    await result.current.handleReplaceActiveTab(makeEntry(overrides))
  })
}

function expectSingleActiveTab(result: HookState, path: string) {
  expect(result.current.tabs).toHaveLength(1)
  expect(result.current.tabs[0].entry.path).toBe(path)
  expect(result.current.activeTabPath).toBe(path)
}

function expectEmptyDocumentState(result: HookState) {
  expect(result.current.tabs).toEqual([])
  expect(result.current.activeTabPath).toBeNull()
}

function silenceConsoleWarn() {
  return vi.spyOn(console, 'warn').mockImplementation(() => {})
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

type Deferred = { promise: Promise<void>; resolve: (value: undefined) => void }
type NavigationMock = ReturnType<typeof vi.fn>

function createPendingNavigation() {
  const deferred = createDeferred<void>()
  const beforeNavigate = vi.fn().mockReturnValueOnce(deferred.promise)
  return { deferred, beforeNavigate }
}

function expectNavigationWaitsForCurrentSave(result: HookState, beforeNavigate: NavigationMock, toPath: string) {
  expect(beforeNavigate).toHaveBeenCalledWith('/vault/a.md', toPath)
  expect(result.current.activeTabPath).toBe('/vault/a.md')
  expect(result.current.tabs[0].content).toBe('# Mock content')
}

async function resolvePendingNavigation(deferred: Deferred) {
  await act(async () => {
    deferred.resolve(undefined)
    await Promise.resolve()
  })
}

describe('useTabManagement lifecycle', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    clearPrefetchCache()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(mockInvoke).mockResolvedValue('# Mock content')
    window.history.replaceState({}, '', '/')
  })

  describe('handleReplaceActiveTab', () => {
    it('replaces the current note with a new entry', async () => {
      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })
      await replaceActiveDocument(result, { path: '/vault/b.md', title: 'B' })
      expectSingleActiveTab(result, '/vault/b.md')
    })

    it('treats /tmp and /private/tmp aliases as the same active note', async () => {
      vi.mocked(mockInvoke)
        .mockResolvedValueOnce('# Stale before pull')
        .mockResolvedValueOnce('# Fresh after pull')
      const beforeNavigate = vi.fn().mockResolvedValue(undefined)

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/private/tmp/vault/active.md', title: 'Active' })

      await act(async () => {
        await result.current.handleReplaceActiveTab(
          makeEntry({ path: '/tmp/vault/active.md', title: 'Active' }),
        )
      })

      expect(beforeNavigate).not.toHaveBeenCalled()
      expect(result.current.activeTabPath).toBe('/tmp/vault/active.md')
      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe('# Fresh after pull')
    })

    it('reloads content when replacing with the same entry', async () => {
      vi.mocked(mockInvoke)
        .mockResolvedValueOnce('# Stale before pull')
        .mockResolvedValueOnce('# Fresh after pull')

      const { result } = renderHook(() => useTabManagement())
      const entry = { path: '/vault/a.md', title: 'A' }
      await selectDocument(result, entry)

      await act(async () => {
        await result.current.handleReplaceActiveTab(makeEntry(entry))
      })

      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe('# Fresh after pull')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
    })

    it('clears the active note when a forced reload hits a missing file path', async () => {
      vi.mocked(mockInvoke)
        .mockResolvedValueOnce('# Existing content')
        .mockRejectedValueOnce(new Error('File does not exist: /vault/a.md'))
      const warnSpy = silenceConsoleWarn()
      const onMissingDocumentPath = vi.fn()

      const { result } = renderHook(() => useTabManagement({ onMissingDocumentPath }))
      const entry = makeEntry({ path: '/vault/a.md', title: 'A' })
      await selectDocument(result, entry)

      await act(async () => {
        await result.current.handleReplaceActiveTab(entry)
      })

      expectEmptyDocumentState(result)
      expect(onMissingDocumentPath).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/vault/a.md', title: 'A' }),
        expect.any(Error),
      )
      warnSpy.mockRestore()
    })

    it('opens a note when no note is active', async () => {
      const { result } = renderHook(() => useTabManagement())
      await replaceActiveDocument(result, { path: '/vault/a.md' })
      expectSingleActiveTab(result, '/vault/a.md')
    })

    it('waits for the active note save before replacing it from note-list navigation', async () => {
      const { deferred, beforeNavigate } = createPendingNavigation()

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      act(() => {
        void result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/b.md', title: 'B' }))
      })

      expectNavigationWaitsForCurrentSave(result, beforeNavigate, '/vault/b.md')
      await resolvePendingNavigation(deferred)

      await vi.waitFor(() => expect(result.current.activeTabPath).toBe('/vault/b.md'))
      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].entry.title).toBe('B')
    })

    it('validates cached content before replacing with a different active note', async () => {
      cacheDocumentContent('/vault/b.md', '# Stale cached B')
      vi.mocked(mockInvoke).mockImplementation((cmd: string) => {
        if (cmd === 'validate_document_source') return Promise.resolve(false)
        return Promise.resolve('# Fresh disk B')
      })

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })
      await replaceActiveDocument(result, { path: '/vault/b.md', title: 'B' })

      expect(result.current.tabs[0].content).toBe('# Fresh disk B')
      expect(vi.mocked(mockInvoke)).toHaveBeenCalledWith('validate_document_source', {
        path: '/vault/b.md',
        content: '# Stale cached B',
      })
    })
  })

  describe('openTabWithContent', () => {
    it('opens a note with pre-loaded content', () => {
      const { result } = renderHook(() => useTabManagement())
      const entry = makeEntry({ path: '/vault/new.md' })

      act(() => {
        result.current.openTabWithContent(entry, '# New note')
      })

      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe('# New note')
      expect(result.current.activeTabPath).toBe('/vault/new.md')
    })

    it('waits for the current note save before opening a newly created note', async () => {
      const { deferred, beforeNavigate } = createPendingNavigation()

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      act(() => {
        result.current.openTabWithContent(makeEntry({ path: '/vault/new.md', title: 'New' }), '# New note')
      })

      expectNavigationWaitsForCurrentSave(result, beforeNavigate, '/vault/new.md')
      await resolvePendingNavigation(deferred)

      await vi.waitFor(() => expect(result.current.activeTabPath).toBe('/vault/new.md'))
      expect(result.current.tabs).toHaveLength(1)
      expect(result.current.tabs[0].content).toBe('# New note')
    })
  })

  describe('setTabs entry sync', () => {
    it('switches to a renamed tab in the same update without losing the active document', async () => {
      const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
      await selectDocument(result, { path: '/vault/old.md', filename: 'old.md' })
      await act(async () => {
        result.current.setTabs(previous => previous.map(tab => ({
          ...tab, entry: { ...tab.entry, path: '/vault/new.md', filename: 'new.md' },
        })))
        await result.current.handleSwitchTab('/vault/new.md')
      })
      expect(result.current.activeTabPath).toBe('/vault/new.md')
      expect(result.current.tabs.find(tab => tab.entry.path === result.current.activeTabPath)?.content).toBe('# Mock content')
    })

    it('updates note entry via setTabs mapper (document root entry sync pattern)', async () => {
      const { result } = renderHook(() => useTabManagement())
      const entry = makeEntry({ path: '/vault/a.md', archived: false })

      await act(async () => {
        await result.current.handleSelectDocument(entry)
      })

      const freshEntry = { ...entry, archived: true }
      act(() => {
        result.current.setTabs(prev => prev.map(tab =>
          tab.entry.path === freshEntry.path ? { ...tab, entry: freshEntry } : tab
        ))
      })

      expect(result.current.tabs[0].entry.archived).toBe(true)
    })
  })

  describe('closeAllTabs', () => {
    it('clears the note and active path', async () => {
      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md' })

      act(() => {
        result.current.closeAllTabs()
      })

      expect(result.current.tabs).toHaveLength(0)
      expect(result.current.activeTabPath).toBeNull()
    })
  })
})
