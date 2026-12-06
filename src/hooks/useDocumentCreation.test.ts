import { makeCreationEntry as makeEntry } from '../test-utils/documentEntryFixtures'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { RAPID_CREATE_DOCUMENT_SETTLE_MS, useDocumentCreation } from './useDocumentCreation'
import type { DocumentCreationConfig } from './useDocumentCreation'
import { requestCreateDocumentInFolder } from './documentCreationRequests'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))



describe('useNoteCreation hook', () => {
  const addEntry = vi.fn()
  const removeEntry = vi.fn()
  const setToastMessage = vi.fn()
  const openTabWithContent = vi.fn()
  const makeConfig = (entries: FileEntry[] = []): DocumentCreationConfig => ({
    addEntry, removeEntry, entries, setToastMessage, documentRootPath: '/test/vault',
  })

  const tabDeps = { openTabWithContent }

  it('creates plain documents without metadata or an injected heading', async () => {
    const { result } = renderHook(() => useDocumentCreation({ ...makeConfig() }, tabDeps))
    await act(async () => { await result.current.handleCreateDocumentImmediate() })
    expect(openTabWithContent.mock.calls[0][1]).toBe('')
  })

  it('creates named plain documents with no knowledge-base frontmatter', async () => {
    const { result } = renderHook(() => useDocumentCreation({ ...makeConfig() }, tabDeps))
    await act(async () => { await result.current.handleCreateDocument('Draft') })
    expect(openTabWithContent.mock.calls[0][1]).toBe('# Draft\n')
  })
  const flushImmediateCreate = async () => {
    await Promise.resolve()
    await Promise.resolve()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.useRealTimers()
  })

  it('handleCreateNote creates entry and opens tab', () => {
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))
    act(() => { result.current.handleCreateDocument('Test Note') })
    expect(addEntry).toHaveBeenCalledTimes(1)
    expect(openTabWithContent).toHaveBeenCalledTimes(1)
    const [createdEntry] = addEntry.mock.calls[0]
    expect(createdEntry.title).toBe('Test Note')
    expect(createdEntry.isA).toBe('Note')
    expect(createdEntry.status).toBeNull()
    expect(openTabWithContent.mock.calls[0][1]).toBe('# Test Note\n')
  })

  it('handleCreateNoteImmediate generates timestamp-based title', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))
    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })
    expect(addEntry).toHaveBeenCalledTimes(1)
    expect(addEntry.mock.calls[0][0].title).toBe('Untitled Document 1700000000')
    expect(addEntry.mock.calls[0][0].filename).toBe('untitled-document-1700000000.md')
    expect(addEntry.mock.calls[0][0].status).toBeNull()
    expect(openTabWithContent.mock.calls[0][1]).toBe('')
    vi.restoreAllMocks()
  })

  it('handleCreateNoteImmediate can target a nested folder in a mounted document root', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockResolvedValueOnce(undefined)
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))

    await act(async () => {
      result.current.handleCreateDocumentImmediate({
        creationPath: 'folder_header',
        folderPath: 'Projects/2026 Planning',
        documentRootPath: '/Users/luca/Team',
      })
      await flushImmediateCreate()
    })

    const createdPath = '/Users/luca/Team/Projects/2026 Planning/untitled-document-1700000000.md'
    expect(vi.mocked(invoke)).toHaveBeenCalledWith('create_document_source', {
      path: createdPath,
      content: '',
      documentRootPath: '/Users/luca/Team',
    })
    expect(addEntry).toHaveBeenCalledWith(expect.objectContaining({
      path: createdPath,
      workspace: expect.objectContaining({ path: '/Users/luca/Team' }),
    }))
    vi.restoreAllMocks()
  })

  it('handles folder create requests from the folder tree event bridge', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockResolvedValueOnce(undefined)
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    renderHook(() => useDocumentCreation(makeConfig(), tabDeps))

    await act(async () => {
      requestCreateDocumentInFolder('Projects/2026 Planning', '/Users/luca/Team')
      await flushImmediateCreate()
    })

    const createdPath = '/Users/luca/Team/Projects/2026 Planning/untitled-document-1700000000.md'
    expect(vi.mocked(invoke)).toHaveBeenCalledWith('create_document_source', {
      path: createdPath,
      content: '',
      documentRootPath: '/Users/luca/Team',
    })
    expect(openTabWithContent).toHaveBeenCalledWith(
      expect.objectContaining({ path: createdPath }),
      '',
    )
    expect(addEntry).toHaveBeenCalledWith(expect.objectContaining({ path: createdPath }))
    vi.restoreAllMocks()
  })

  it('handleCreateNoteImmediate generates unique names on rapid calls via timestamp', async () => {
    vi.useFakeTimers()
    let ts = 1700000000000
    vi.spyOn(Date, 'now').mockImplementation(() => { ts += 1000; return ts })
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))
    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })
    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })
    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })
    const filenames = addEntry.mock.calls.map(([e]: [FileEntry]) => e.filename)
    // Each call consumes Date.now() multiple times (filename + buildNewEntry), so just verify uniqueness
    expect(new Set(filenames).size).toBe(3)
    for (const fn of filenames) {
      expect(fn).toMatch(/^untitled-document-\d+\.md$/)
    }
    vi.restoreAllMocks()
  })

  it('handleCreateNoteImmediate avoids filename collisions when called twice in the same second', async () => {
    vi.useFakeTimers()
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))

    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })
    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })

    const filenames = addEntry.mock.calls.map(([entry]: [FileEntry]) => entry.filename)
    expect(filenames).toEqual([
      'untitled-document-1700000000.md',
      'untitled-document-1700000000-2.md',
    ])

    vi.restoreAllMocks()
  })

  it('serializes rapid immediate-create bursts after the first note', async () => {
    vi.useFakeTimers()
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))

    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })

    expect(addEntry).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })
    expect(addEntry).toHaveBeenCalledTimes(2)

    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })
    expect(addEntry).toHaveBeenCalledTimes(3)

    vi.restoreAllMocks()
  })

  it('waits for slow immediate note persistence before starting the queued create', async () => {
    vi.useFakeTimers()
    vi.mocked(isTauri).mockReturnValue(true)
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    let resolveFirstWrite: () => void
    const firstWrite = new Promise<void>((resolve) => {
      resolveFirstWrite = resolve
    })
    vi.mocked(invoke)
      .mockImplementationOnce(() => firstWrite)
      .mockResolvedValue(undefined)
    const createCalls = () => vi.mocked(invoke).mock.calls.filter(([command]) => command === 'create_document_source')
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))

    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })

    expect(createCalls()).toHaveLength(1)

    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS * 3)
      await flushImmediateCreate()
    })

    expect(createCalls()).toHaveLength(1)

    await act(async () => {
      resolveFirstWrite()
      await flushImmediateCreate()
    })
    await act(async () => {
      vi.advanceTimersByTime(RAPID_CREATE_DOCUMENT_SETTLE_MS)
      await flushImmediateCreate()
    })

    expect(createCalls()).toHaveLength(2)
    expect(addEntry).toHaveBeenCalledTimes(2)
    vi.restoreAllMocks()
  })

  it('handleCreateNoteImmediate persists plain documents under Windows verbatim document roots', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockResolvedValueOnce(undefined)
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)
    const windowsDocumentRootPath = String.raw`\\?\C:\Users\alex\Documents\Ink`
    const createdPath = String.raw`\\?\C:\Users\alex\Documents\Ink/untitled-document-1700000000.md`
    const { result } = renderHook(() => useDocumentCreation({
      ...makeConfig(),
      documentRootPath: windowsDocumentRootPath,
    }, tabDeps))

    await act(async () => {
      result.current.handleCreateDocumentImmediate()
      await flushImmediateCreate()
    })

    expect(vi.mocked(invoke)).toHaveBeenCalledWith('create_document_source', {
      path: createdPath,
      content: '',
      documentRootPath: windowsDocumentRootPath,
    })
    expect(addEntry).toHaveBeenCalledWith(expect.objectContaining({
      path: createdPath,
      filename: 'untitled-document-1700000000.md',
      isA: 'Note',
    }))
    expect(setToastMessage).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('wikilink creation blocks when the generated filename already exists', async () => {
    const existing = makeEntry({ path: '/test/vault/briefing.md', filename: 'briefing.md', title: 'Existing Briefing', isA: 'Note' })
    const { result } = renderHook(() => useDocumentCreation(makeConfig([existing]), tabDeps))

    let created = true
    await act(async () => {
      created = await result.current.handleCreateDocumentFromWikilink('Briefing')
    })

    expect(created).toBe(false)
    expect(addEntry).not.toHaveBeenCalled()
    expect(openTabWithContent).not.toHaveBeenCalled()
    expect(setToastMessage).toHaveBeenCalledWith('Cannot create "Briefing" because "briefing.md" already exists.')
  })

  it('reverts optimistic creation when disk write fails (Tauri)', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockRejectedValueOnce(new Error('disk full'))
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), tabDeps))
    await act(async () => {
      result.current.handleCreateDocument('Failing Note')
      await new Promise(r => setTimeout(r, 0))
    })
    expect(removeEntry).toHaveBeenCalled()
    expect(setToastMessage).toHaveBeenCalledWith('Could not create the document. Check the folder and try again.')
  })

})
