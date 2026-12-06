import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

import { useAppSave } from './useAppSave'
import { AUTO_SAVE_DEBOUNCE_MS } from './useEditorSave'
import type { FileEntry } from '../types'
import { isTauri } from '../mock-tauri/index'
import { invoke } from '@tauri-apps/api/core'

const { startTransitionMock } = vi.hoisted(() => ({
  startTransitionMock: vi.fn((callback: () => void) => callback()),
}))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    startTransition: startTransitionMock,
  }
})

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn().mockResolvedValue(undefined),
  updateMockContent: vi.fn(),
}))

function makeEntry(path: string, title = 'Test', filename = 'test.md'): FileEntry {
  return { path, title, filename, content: '', outgoingLinks: [], snippet: '', wordCount: 0, isA: 'Note', status: null, createdAt: null, modifiedAt: null, icon: null, tags: [] } as unknown as FileEntry
}

describe('useAppSave', () => {
  const deps = {
    updateEntry: vi.fn(),
    setTabs: vi.fn(),
    handleSwitchTab: vi.fn(),
    setToastMessage: vi.fn(),
    loadModifiedFiles: vi.fn(),
    onInternalDocumentWrite: vi.fn(),
    trackUnsaved: vi.fn(),
    clearUnsaved: vi.fn(),
    unsavedPaths: new Set<string>(),
    tabs: [] as Array<{ entry: FileEntry; content: string }>,
    activeTabPath: null as string | null,
    handleRenameDocument: vi.fn().mockResolvedValue(undefined),
    handleRenameFilename: vi.fn().mockResolvedValue(undefined),
    replaceEntry: vi.fn(),
    resolvedPath: '/vault',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.mocked(isTauri).mockReturnValue(false)
    deps.unsavedPaths = new Set()
    deps.tabs = []
    deps.activeTabPath = null
    deps.trackUnsaved.mockReset()
    deps.onInternalDocumentWrite.mockReset()
    deps.handleRenameDocument.mockResolvedValue(undefined)
    deps.handleRenameFilename.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function renderSave(overrides = {}) {
    return renderHook(() => useAppSave({ ...deps, ...overrides }))
  }

  it('returns a failed manual rename result to the dialog without refreshing Git', async () => {
    deps.handleRenameFilename.mockResolvedValue(null)
    const entry = makeEntry('/vault/old.md', 'Old', 'old.md')
    const { result } = renderSave({ tabs: [{ entry, content: '# Old' }], activeTabPath: entry.path })
    let renamed: unknown
    await act(async () => { renamed = await result.current.handleFilenameRename(entry.path, 'existing') })
    expect(renamed).toBe(false)
    expect(deps.loadModifiedFiles).not.toHaveBeenCalled()
  })

  function renderMissingDocumentRootDraft(path = 'C:\\Users\\Luca\\Notes\\draft.md') {
    vi.mocked(isTauri).mockReturnValue(true)
    const entry = makeEntry(path, 'Draft', 'draft.md')

    return {
      path,
      ...renderSave({
        resolvedPath: '',
        tabs: [{ entry, content: '# Draft\n\nBody' }],
        activeTabPath: path,
        unsavedPaths: new Set([path]),
      }),
    }
  }

  function renderAutoSaveScopeDraft({
    initialDocumentRootPath,
    filePath,
  }: {
    initialDocumentRootPath: string
    filePath: string
  }) {
    vi.useFakeTimers()
    vi.mocked(isTauri).mockReturnValue(true)
    const entry = makeEntry(filePath, 'Draft', 'draft.md')
    const tabs = [{ entry, content: '# Draft' }]

    return {
      entry,
      ...renderHook(
        ({ documentRootPath }: { documentRootPath: string }) => useAppSave({
          ...deps,
          resolvedPath: documentRootPath,
          tabs,
          activeTabPath: entry.path,
          unsavedPaths: new Set([entry.path]),
        }),
        { initialProps: { documentRootPath: initialDocumentRootPath } },
      ),
    }
  }

  function expectNoSaveDocumentContent() {
    expect(vi.mocked(invoke)).not.toHaveBeenCalledWith('save_document_source', expect.anything())
    expect(deps.clearUnsaved).not.toHaveBeenCalled()
  }

  async function expectPendingAutosaveDroppedAfterDocumentRootChange(
    hook: ReturnType<typeof renderAutoSaveScopeDraft>,
    nextDocumentRootPath: string,
  ) {
    act(() => {
      hook.result.current.handleContentChange(hook.entry.path, '# Draft\n\nUnsaved')
    })

    hook.rerender({ documentRootPath: nextDocumentRootPath })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS)
    })

    expectNoSaveDocumentContent()
  }

  it('exposes contentChangeRef', () => {
    const { result } = renderSave()
    expect(result.current.contentChangeRef).toBeDefined()
    expect(typeof result.current.contentChangeRef.current).toBe('function')
  })

  it('exposes handleSave', () => {
    const { result } = renderSave()
    expect(typeof result.current.handleSave).toBe('function')
  })

  it('exposes handleTitleSync', () => {
    const { result } = renderSave()
    expect(typeof result.current.handleTitleSync).toBe('function')
  })

  it('exposes flushBeforeAction', () => {
    const { result } = renderSave()
    expect(typeof result.current.flushBeforeAction).toBe('function')
  })

  it('handleSave calls save with no fallback when no active tab', async () => {
    const { result } = renderSave()

    await act(async () => { await result.current.handleSave() })

    // Should not throw — just a no-op save
  })

  it('handleSave provides fallback for unsaved active tab', async () => {
    const entry = makeEntry('/vault/note.md', 'note', 'note.md')
    const unsavedPaths = new Set(['/vault/note.md'])
    const tabs = [{ entry, content: '# Hello' }]

    const { result } = renderSave({
      tabs,
      activeTabPath: '/vault/note.md',
      unsavedPaths,
    })

    await act(async () => { await result.current.handleSave() })

    // Should complete without error
  })

  it('handles Windows invalid path save failures without clearing unsaved content', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const path = 'C:\\Users\\@raflymln\\notes\\untitled-note-1777236475.md'
    const entry = makeEntry(path, 'Untitled Note 1777236475', 'untitled-note-1777236475.md')
    vi.mocked(invoke).mockRejectedValueOnce(
      new Error('The filename, directory name, or volume label syntax is incorrect. (os error 123)'),
    )

    const { result } = renderSave({
      resolvedPath: 'C:\\Users\\@raflymln\\notes',
      tabs: [{ entry, content: '# Draft\n\nBody' }],
      activeTabPath: path,
      unsavedPaths: new Set([path]),
    })

    let saved = true
    await act(async () => {
      saved = await result.current.handleSave()
    })

    expect(saved).toBe(false)
    expect(deps.setToastMessage).toHaveBeenCalledWith(
      'Save failed: The document path is invalid on this platform. Rename the file or move it to a valid folder, then try again.',
    )
    expect(deps.clearUnsaved).not.toHaveBeenCalled()
    expect(vi.mocked(invoke)).not.toHaveBeenCalledWith('auto_rename_untitled', expect.anything())
    consoleSpy.mockRestore()
  })

  it('pauses manual saves when a stale editor has no active document root', async () => {
    const { result } = renderMissingDocumentRootDraft()

    let saved = true
    await act(async () => {
      saved = await result.current.handleSave()
    })

    expect(saved).toBe(false)
    expect(deps.setToastMessage).toHaveBeenCalledWith('Open a folder or document before saving.')
    expectNoSaveDocumentContent()
  })

  it('pauses stale auto-save timers when the active document root disappears before debounce fires', async () => {
    await expectPendingAutosaveDroppedAfterDocumentRootChange(
      renderAutoSaveScopeDraft({ initialDocumentRootPath: '/vault', filePath: '/vault/draft.md' }),
      '',
    )
  })

  it('drops pending auto-save content when the active document root changes', async () => {
    await expectPendingAutosaveDroppedAfterDocumentRootChange(
      renderAutoSaveScopeDraft({ initialDocumentRootPath: '/old-vault', filePath: '/old-vault/draft.md' }),
      '/new-vault',
    )
  })

  it('ignores stale editor changes outside the active document root', async () => {
    const { result, entry } = renderAutoSaveScopeDraft({
      initialDocumentRootPath: '/new-vault',
      filePath: '/old-vault/draft.md',
    })

    act(() => {
      result.current.handleContentChange(entry.path, '# Draft\n\nStale edit')
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS)
    })

    expectNoSaveDocumentContent()
    expect(deps.trackUnsaved).not.toHaveBeenCalled()
  })

  it('does not flush unsaved tab content to disk without an active document root', async () => {
    const { path, result } = renderMissingDocumentRootDraft()

    await act(async () => {
      await result.current.flushBeforeAction(path)
    })

    expect(deps.setToastMessage).toHaveBeenCalledWith('Open a folder or document before saving.')
    expectNoSaveDocumentContent()
  })

  it('handleContentChange is a function', () => {
    const { result } = renderSave()
    expect(typeof result.current.handleContentChange).toBe('function')
  })

  it('marks the edited path as unsaved immediately on content change', () => {
    const entry = makeEntry('/vault/note.md', 'Note', 'note.md')
    const { result } = renderSave({
      tabs: [{ entry, content: '# Note\n\nBefore' }],
      activeTabPath: entry.path,
    })

    act(() => {
      result.current.handleContentChange(entry.path, '# Note\n\nAfter')
    })

    expect(deps.trackUnsaved).toHaveBeenCalledWith(entry.path)
  })

  it('bumps modifiedAt in live entry state after saving', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-16T14:45:00Z'))

    const entry = makeEntry('/vault/note.md', 'Note', 'note.md')
    const { result } = renderSave({
      tabs: [{ entry, content: '# Note\n\nBefore' }],
      activeTabPath: entry.path,
      unsavedPaths: new Set([entry.path]),
    })

    await act(async () => {
      result.current.handleContentChange(entry.path, '# Note\n\nAfter')
      await result.current.handleSave()
      vi.advanceTimersByTime(200)
      await Promise.resolve()
    })

    expect(deps.updateEntry).toHaveBeenCalledWith(
      entry.path,
      expect.objectContaining({
        modifiedAt: Math.floor(new Date('2026-04-16T14:45:00Z').getTime() / 1000),
      }),
    )
  })
})
