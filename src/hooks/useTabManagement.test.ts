import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { useTabManagement, prefetchDocumentContent, clearPrefetchCache } from './useTabManagement'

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

async function selectDocumentWithTimers(result: HookState, overrides: Partial<FileEntry>, advanceMs: number) {
  let openPromise!: Promise<void>
  act(() => {
    openPromise = result.current.handleSelectDocument(makeEntry(overrides))
  })

  await act(async () => {
    await vi.advanceTimersByTimeAsync(advanceMs)
    await openPromise
  })
}

async function withFakeTimers(run: () => Promise<void>) {
  vi.useFakeTimers()
  await Promise.resolve().then(run).finally(() => vi.useRealTimers())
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

type TabManagementOptions = Parameters<typeof useTabManagement>[0]
type DocumentFailureCallback = ReturnType<typeof vi.fn>

async function expectFailedSelectionClearsDocument(options: {
  errorMessage: string
  selectedEntry: Partial<FileEntry>
  hookOptions?: TabManagementOptions
  expectedCallback?: {
    mock: DocumentFailureCallback
    entry: Partial<FileEntry>
  }
}) {
  vi.mocked(mockInvoke).mockRejectedValueOnce(new Error(options.errorMessage))
  const warnSpy = silenceConsoleWarn()

  await Promise.resolve().then(async () => {
    const { result } = renderHook(() => useTabManagement(options.hookOptions))
    await selectDocument(result, options.selectedEntry)

    expectEmptyDocumentState(result)
    if (options.expectedCallback) {
      expect(options.expectedCallback.mock).toHaveBeenCalledWith(
        expect.objectContaining(options.expectedCallback.entry),
        expect.any(Error),
      )
    }
  }).finally(() => warnSpy.mockRestore())
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

type Deferred = { promise: Promise<void>; resolve: (value: undefined) => void }

function createPendingNavigation() {
  const deferred = createDeferred<void>()
  const beforeNavigate = vi.fn().mockReturnValueOnce(deferred.promise)
  return { deferred, beforeNavigate }
}

async function resolvePendingNavigation(deferred: Deferred) {
  await act(async () => {
    deferred.resolve(undefined)
    await Promise.resolve()
  })
}

describe('useTabManagement selection', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    clearPrefetchCache()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(mockInvoke).mockResolvedValue('# Mock content')
    window.history.replaceState({}, '', '/')
  })

  it('starts with no note and null active path', () => {
    const { result } = renderHook(() => useTabManagement())
    expect(result.current.tabs).toEqual([])
    expect(result.current.activeTabPath).toBeNull()
  })

  describe('handleSelectNote', () => {
    it('opens a note and sets it active', async () => {
      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/a.md' })
      expectSingleActiveTab(result, '/vault/note/a.md')
    })

    it('normalizes partially hydrated note metadata before opening after reload churn', async () => {
      const partialEntry = {
        path: '/vault/note/apple-mail.md',
        title: undefined,
        filename: undefined,
        aliases: undefined,
        outgoingLinks: undefined,
      } as unknown as FileEntry

      const { result } = renderHook(() => useTabManagement())
      await act(async () => {
        await result.current.handleSelectDocument(partialEntry)
      })

      expectSingleActiveTab(result, '/vault/note/apple-mail.md')
      expect(result.current.tabs[0].entry).toEqual(expect.objectContaining({
        filename: 'apple-mail.md',
        title: 'apple-mail',
        aliases: [],
        outgoingLinks: [],
      }))
    })

    it('ignores note-open requests without a usable path', async () => {
      const { result } = renderHook(() => useTabManagement())

      await act(async () => {
        await result.current.handleSelectDocument(makeEntry({ path: ' ' }))
      })

      expect(result.current.tabs).toEqual([])
      expect(result.current.activeTabPath).toBeNull()
      expect(vi.mocked(mockInvoke)).not.toHaveBeenCalled()
    })

    it('switches the active path immediately while the next note is still loading', async () => {
      let resolveContent: (value: string) => void
      vi.mocked(mockInvoke).mockImplementationOnce(
        () => new Promise<string>((resolve) => { resolveContent = resolve }),
      )

      const { result } = renderHook(() => useTabManagement())
      void act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: '/vault/note/pending.md', title: 'Pending' }))
      })

      expect(result.current.activeTabPath).toBe('/vault/note/pending.md')
      expect(result.current.tabs).toEqual([])

      await act(async () => {
        requireResolver(resolveContent)('# Pending content')
      })

      expect(result.current.tabs[0].entry.path).toBe('/vault/note/pending.md')
      expect(result.current.tabs[0].content).toBe('# Pending content')
    })

    it('does not reopen a stale note load after all tabs are closed', async () => {
      const content = createDeferred<string>()
      vi.mocked(mockInvoke).mockImplementationOnce(() => content.promise)

      const { result } = renderHook(() => useTabManagement())
      void act(() => {
        void result.current.handleSelectDocument(makeEntry({ path: '/old-vault/note/pending.md', title: 'Pending' }))
      })

      act(() => {
        result.current.closeAllTabs()
      })

      await act(async () => {
        content.resolve('# Stale content')
        await content.promise
      })

      expect(result.current.tabs).toEqual([])
      expect(result.current.activeTabPath).toBeNull()
    })

    it('replaces the current note when selecting a different one', async () => {
      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })
      await selectDocument(result, { path: '/vault/b.md', title: 'B' })
      expectSingleActiveTab(result, '/vault/b.md')
    })

    it('keeps a dirty already-open note in place when selecting it again', async () => {
      const entry = { path: '/vault/a.md' }
      const { result: dirtyResult } = renderHook(() => useTabManagement({
        hasUnsavedChanges: (path) => path === '/vault/a.md',
      }))
      await selectDocument(dirtyResult, entry)
      act(() => {
        dirtyResult.current.setTabs(prev => prev.map(tab =>
          tab.entry.path === entry.path ? { ...tab, content: '# Local draft' } : tab
        ))
      })

      await act(async () => {
        await dirtyResult.current.handleSelectDocument(makeEntry(entry))
      })

      expect(dirtyResult.current.tabs).toHaveLength(1)
      expect(dirtyResult.current.tabs[0].content).toBe('# Local draft')
    })

    it('retries transient note content load failures before opening the note', async () => {
      vi.mocked(mockInvoke)
        .mockRejectedValueOnce(new Error('transient IPC failure'))
        .mockResolvedValueOnce('# Recovered content')
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      try {
        await withFakeTimers(async () => {
          const { result } = renderHook(() => useTabManagement())
          await selectDocumentWithTimers(result, { path: '/vault/note/recovered.md' }, 120)

          expect(result.current.tabs).toHaveLength(1)
          expect(result.current.tabs[0].content).toBe('# Recovered content')
          expect(vi.mocked(mockInvoke)).toHaveBeenCalledTimes(2)
          expect(warnSpy).not.toHaveBeenCalled()
        })
      } finally {
        warnSpy.mockRestore()
      }
    })

    it('does not display a note as empty when content loading fails', async () => {
      vi.mocked(mockInvoke).mockRejectedValue(new Error('transient IPC failure'))
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      try {
        await withFakeTimers(async () => {
          const { result } = renderHook(() => useTabManagement())
          await selectDocumentWithTimers(result, { path: '/vault/note/failing.md' }, 1_240)

          expect(result.current.tabs).toEqual([])
          expect(result.current.activeTabPath).toBeNull()
          expect(warnSpy).toHaveBeenCalledWith('Failed to load document content:', expect.any(Error))
        })
      } finally {
        warnSpy.mockRestore()
      }
    })

    it('clears the active note when the file is missing on disk', async () => {
      const onMissingDocumentPath = vi.fn()

      await expectFailedSelectionClearsDocument({
        errorMessage: 'File does not exist: /vault/note/missing.md',
        selectedEntry: { path: '/vault/note/missing.md', title: 'Missing Note' },
        hookOptions: { onMissingDocumentPath },
        expectedCallback: {
          mock: onMissingDocumentPath,
          entry: { path: '/vault/note/missing.md', title: 'Missing Note' },
        },
      })
    })

    it('returns to the empty state when note content is not valid UTF-8 text', async () => {
      const onUnreadableDocumentContent = vi.fn()

      await expectFailedSelectionClearsDocument({
        errorMessage: 'File is not valid UTF-8 text: /vault/note/bad.csv',
        selectedEntry: {
          path: '/vault/note/bad.csv',
          filename: 'bad.csv',
          title: 'bad.csv',
          fileKind: 'text',
        },
        hookOptions: { onUnreadableDocumentContent },
        expectedCallback: {
          mock: onUnreadableDocumentContent,
          entry: { path: '/vault/note/bad.csv', title: 'bad.csv' },
        },
      })
    })

    it('opens binary image files without trying to load them as text notes', async () => {
      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, {
        path: '/vault/assets/photo.png',
        filename: 'photo.png',
        title: 'photo.png',
        fileKind: 'binary',
      })

      expectSingleActiveTab(result, '/vault/assets/photo.png')
      expect(result.current.tabs[0].content).toBe('')
      expect(vi.mocked(mockInvoke)).not.toHaveBeenCalled()
    })

    it('returns to the empty state when no document root is selected', async () => {
      await expectFailedSelectionClearsDocument({
        errorMessage: 'ink:i18n-error:{"key":"native.error.noDocumentFolder"}',
        selectedEntry: { path: '/vault/note/orphaned.md', title: 'Orphaned Note' },
      })
    })

    it('reports an unavailable document root instead of opening a blank stale tab', async () => {
      const onDocumentRootUnavailable = vi.fn()

      await expectFailedSelectionClearsDocument({
        errorMessage: 'ink:i18n-error:{"key":"native.error.documentFolderUnavailable"}',
        selectedEntry: { path: '/vault/note/orphaned.md', title: 'Orphaned Note' },
        hookOptions: { onDocumentRootUnavailable },
        expectedCallback: {
          mock: onDocumentRootUnavailable,
          entry: { path: '/vault/note/orphaned.md', title: 'Orphaned Note' },
        },
      })
    })

    it('uses the note-window document root path when Tauri reloads the selected note', async () => {
      vi.mocked(isTauri).mockReturnValue(true)
      vi.mocked(invoke).mockResolvedValue('# Window content')
      window.history.replaceState(
        {},
        '',
        "/?window=document&path=%2Fvault%2Fnote%2Ftest.md&documentRootPath=%2Fvault&title=Test+Note",
      )

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, { path: '/vault/note/test.md', title: 'Test Note' })

      expect(vi.mocked(invoke)).toHaveBeenCalledWith('read_document_source', {
        path: '/vault/note/test.md',
        documentRootPath: '/vault',
      })
      expect(result.current.tabs[0].content).toBe('# Window content')
    })

    it('uses the entry workspace document root path when Tauri opens a mounted workspace note', async () => {
      vi.mocked(isTauri).mockReturnValue(true)
      vi.mocked(invoke).mockResolvedValue('# Workspace content')

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, {
        path: '/team/ink-app.md',
        title: 'Ink',
        workspace: {
          id: 'team',
          label: 'Team',
          alias: 'team',
          path: '/team',
          shortLabel: 'TE',
          color: null,
          icon: null,
          available: true,
        },
      })

      expect(vi.mocked(invoke)).toHaveBeenCalledWith('read_document_source', {
        path: '/team/ink-app.md',
        documentRootPath: '/team',
      })
      expect(result.current.tabs[0].content).toBe('# Workspace content')
    })

    it('does not reuse cached content across workspaces with the same relative note path', async () => {
      vi.mocked(isTauri).mockReturnValue(true)
      vi.mocked(invoke).mockImplementation((_cmd: string, args?: { documentRootPath?: string }) => (
        Promise.resolve(args?.documentRootPath === '/team' ? '# Team content' : '# Personal content')
      ))

      const personalWorkspace = {
        id: 'personal',
        label: 'Personal',
        alias: 'personal',
        path: '/personal',
        shortLabel: 'PE',
        color: null,
        icon: null,
        available: true,
      }
      const teamWorkspace = { ...personalWorkspace, id: 'team', label: 'Team', alias: 'team', path: '/team', shortLabel: 'TE' }
      prefetchDocumentContent(makeEntry({ path: 'shared.md', workspace: personalWorkspace }))
      await vi.waitFor(() => expect(vi.mocked(invoke)).toHaveBeenCalledWith('read_document_source', {
        path: 'shared.md',
        documentRootPath: '/personal',
      }))

      const { result } = renderHook(() => useTabManagement())
      await selectDocument(result, {
        path: 'shared.md',
        title: 'Shared',
        workspace: teamWorkspace,
      })

      expect(vi.mocked(invoke)).toHaveBeenCalledWith('read_document_source', {
        path: 'shared.md',
        documentRootPath: '/team',
      })
      expect(result.current.tabs[0].content).toBe('# Team content')
    })
  })

  describe('rapid switching safety', () => {
    it('only activates the last note when switching rapidly', async () => {
      let resolveA: (v: string) => void
      let resolveB: (v: string) => void
      vi.mocked(mockInvoke)
        .mockImplementationOnce(() => new Promise<string>((r) => { resolveA = r as (v: string) => void }))
        .mockImplementationOnce(() => new Promise<string>((r) => { resolveB = r as (v: string) => void }))

      const { result } = renderHook(() => useTabManagement())

      let selectADone = false
      await act(async () => {
        result.current.handleSelectDocument(makeEntry({ path: '/vault/a.md', title: 'A' })).then(() => { selectADone = true })
        await Promise.resolve()
      })

      let selectBDone = false
      await act(async () => {
        result.current.handleSelectDocument(makeEntry({ path: '/vault/b.md', title: 'B' })).then(() => { selectBDone = true })
        await Promise.resolve()
      })

      await act(async () => { requireResolver(resolveB)('# B content') })
      await act(async () => { requireResolver(resolveA)('# A content') })

      await vi.waitFor(() => expect(selectADone && selectBDone).toBe(true))

      expect(result.current.activeTabPath).toBe('/vault/b.md')
    })

    it('waits for beforeNavigate before switching away from the current note', async () => {
      const beforeNavigate = vi.fn(() => createDeferred<void>().promise)
      const deferred = createDeferred<void>()
      beforeNavigate.mockReturnValueOnce(deferred.promise)

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      let replaceDone = false
      await act(async () => {
        result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/b.md', title: 'B' }))
          .then(() => { replaceDone = true })
        await Promise.resolve()
      })

      expect(beforeNavigate).toHaveBeenCalledWith('/vault/a.md', '/vault/b.md')
      expect(result.current.activeTabPath).toBe('/vault/a.md')
      expect(replaceDone).toBe(false)

      await act(async () => {
        deferred.resolve(undefined)
        await Promise.resolve()
      })

      await vi.waitFor(() => expect(replaceDone).toBe(true))
      expectSingleActiveTab(result, '/vault/b.md')
    })

    it('records the requested note while the current note is still saving', async () => {
      const { deferred, beforeNavigate } = createPendingNavigation()

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      await act(async () => {
        void result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/b.md', title: 'B' }))
        await Promise.resolve()
      })

      expect(result.current.activeTabPath).toBe('/vault/a.md')
      expect(result.current.requestedActiveTabPathRef.current).toBe('/vault/b.md')

      await resolvePendingNavigation(deferred)

      await vi.waitFor(() => expect(result.current.activeTabPath).toBe('/vault/b.md'))
      expect(result.current.requestedActiveTabPathRef.current).toBe('/vault/b.md')
    })

    it('keeps only the latest target when note switches overlap during beforeNavigate', async () => {
      const first = createDeferred<void>()
      const second = createDeferred<void>()
      const beforeNavigate = vi.fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      let switchToBDone = false
      await act(async () => {
        result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/b.md', title: 'B' }))
          .then(() => { switchToBDone = true })
        await Promise.resolve()
      })

      let switchToCDone = false
      await act(async () => {
        result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/c.md', title: 'C' }))
          .then(() => { switchToCDone = true })
        await Promise.resolve()
      })

      await act(async () => {
        first.resolve(undefined)
        await Promise.resolve()
      })
      expect(result.current.activeTabPath).toBe('/vault/a.md')

      await act(async () => {
        second.resolve(undefined)
        await Promise.resolve()
      })

      await vi.waitFor(() => expect(switchToBDone && switchToCDone).toBe(true))
      expect(result.current.activeTabPath).toBe('/vault/c.md')
    })

    it('keeps the current note active when beforeNavigate fails', async () => {
      const beforeNavigate = vi.fn().mockRejectedValueOnce(new Error('save failed'))
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const { result } = renderHook(() => useTabManagement({ beforeNavigate }))
      await selectDocument(result, { path: '/vault/a.md', title: 'A' })

      await act(async () => {
        await result.current.handleReplaceActiveTab(makeEntry({ path: '/vault/b.md', title: 'B' }))
      })

      expect(result.current.activeTabPath).toBe('/vault/a.md')
      expect(result.current.requestedActiveTabPathRef.current).toBe('/vault/a.md')
      expect(warnSpy).toHaveBeenCalledWith(
        'Failed to persist document before navigation:',
        expect.any(Error),
      )
      warnSpy.mockRestore()
    })
  })
})

function requireResolver<T>(resolver: T | null): T {
  if (resolver === null) throw new Error('Deferred resolver was not initialized')
  return resolver
}
