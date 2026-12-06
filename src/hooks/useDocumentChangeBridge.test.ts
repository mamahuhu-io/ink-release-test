import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useDocumentChangeBridge } from './useDocumentChangeBridge'
import type { FileEntry } from '../types'

function makeEntry(path: string, title = 'Test'): FileEntry {
  return { path, title, filename: path.split('/').pop() ?? 'document.md', content: '', outgoingLinks: [], snippet: '', wordCount: 0, isA: 'Note', status: null, createdAt: null, modifiedAt: null, icon: null, tags: [] } as unknown as FileEntry
}

function expectDocumentIndexReloaded(options: {
  reloadFileIndex: ReturnType<typeof vi.fn>
  reloadFolders: ReturnType<typeof vi.fn>
}) {
  const { reloadFileIndex, reloadFolders } = options
  expect(reloadFileIndex).toHaveBeenCalledOnce()
  expect(reloadFolders).toHaveBeenCalledOnce()
}

describe('useDocumentChangeBridge', () => {
  const onSelectDocument = vi.fn()
  let reloadFileIndex: ReturnType<typeof vi.fn>
  let reloadFolders: ReturnType<typeof vi.fn>
  let removeActiveDocument: ReturnType<typeof vi.fn>
  let replaceActiveTab: ReturnType<typeof vi.fn>
  let hasUnsavedChanges: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    reloadFileIndex = vi.fn().mockResolvedValue([])
    reloadFolders = vi.fn()
    removeActiveDocument = vi.fn()
    replaceActiveTab = vi.fn().mockResolvedValue(undefined)
    hasUnsavedChanges = vi.fn(() => false)
  })

  function renderBridge(
    entries: FileEntry[] = [],
    activeTabPath: string | null = null,
    overrides: Partial<{
      hasUnsavedChanges: typeof hasUnsavedChanges
      refocusActiveEditor: (path: string) => void
      shouldRefocusActiveEditor: () => boolean
    }> = {},
  ) {
    const entriesByPath = new Map(entries.map(e => [e.path, e]))
    return renderHook(() =>
      useDocumentChangeBridge({
        entriesByPath,
        documentRootPath: '/vault',
        reloadFileIndex,
        reloadFolders,
        removeActiveDocument,
        replaceActiveTab,
        hasUnsavedChanges: overrides.hasUnsavedChanges ?? hasUnsavedChanges,
        shouldRefocusActiveEditor: overrides.shouldRefocusActiveEditor,
        refocusActiveEditor: overrides.refocusActiveEditor,
        onSelectDocument,
        activeTabPath,
      }),
    )
  }

  it('opens a note by path when entry exists', () => {
    const entry = makeEntry('/vault/note.md')
    const { result } = renderBridge([entry])

    act(() => { result.current.openDocumentByPath('/vault/note.md') })

    expect(onSelectDocument).toHaveBeenCalledWith(entry)
    expect(reloadFileIndex).not.toHaveBeenCalled()
  })

  it('opens a note by relative path', () => {
    const entry = makeEntry('/vault/note.md')
    const { result } = renderBridge([entry])

    act(() => { result.current.openDocumentByPath('note.md') })

    expect(onSelectDocument).toHaveBeenCalledWith(entry)
  })

  it('reloads document root when entry not found', async () => {
    const fresh = makeEntry('/vault/new.md')
    reloadFileIndex.mockResolvedValue([fresh])
    const { result } = renderBridge([])

    await act(async () => { result.current.openDocumentByPath('/vault/new.md') })

    expect(reloadFileIndex).toHaveBeenCalled()
    expect(onSelectDocument).toHaveBeenCalledWith(fresh)
  })

  it('handlePulseOpenNote opens existing entry', () => {
    const entry = makeEntry('/vault/pulse.md')
    const { result } = renderBridge([entry])

    act(() => { result.current.handlePulseOpenDocument('pulse.md') })

    expect(onSelectDocument).toHaveBeenCalledWith(entry)
  })

  it('handlePulseOpenNote does nothing for missing entry', () => {
    const { result } = renderBridge([])

    act(() => { result.current.handlePulseOpenDocument('missing.md') })

    expect(onSelectDocument).not.toHaveBeenCalled()
  })

  it('handleAgentFileCreated reloads and opens created note', async () => {
    const fresh = makeEntry('/vault/created.md')
    reloadFileIndex.mockResolvedValue([fresh])
    const { result } = renderBridge([])

    await act(async () => { result.current.handleAgentFileCreated('created.md') })

    expect(reloadFileIndex).toHaveBeenCalled()
    expect(onSelectDocument).toHaveBeenCalledWith(fresh)
  })

  it('handleAgentFileModified refreshes the active tab with fresh disk content', async () => {
    const fresh = makeEntry('/vault/active.md', 'Fresh active')
    reloadFileIndex.mockResolvedValue([fresh])
    const { result } = renderBridge([], '/vault/active.md')

    await act(async () => { result.current.handleAgentFileModified('active.md') })

    expectDocumentIndexReloaded({ reloadFileIndex, reloadFolders })
    expect(removeActiveDocument).not.toHaveBeenCalled()
    expect(replaceActiveTab).toHaveBeenCalledWith(fresh)
  })

  it('refocuses the editor after agent changes refresh the focused active tab', async () => {
    const fresh = makeEntry('/vault/active.md', 'Fresh active')
    const shouldRefocusActiveEditor = vi.fn(() => true)
    const refocusActiveEditor = vi.fn()
    reloadFileIndex.mockResolvedValue([fresh])
    const { result } = renderBridge([], '/vault/active.md', {
      refocusActiveEditor,
      shouldRefocusActiveEditor,
    })

    await act(async () => { result.current.handleAgentFileModified('active.md') })

    expect(shouldRefocusActiveEditor).toHaveBeenCalledOnce()
    expect(refocusActiveEditor).toHaveBeenCalledWith('/vault/active.md')
  })

  it('handleAgentFileModified keeps the active tab mounted for other notes', async () => {
    const active = makeEntry('/vault/other.md', 'Other')
    reloadFileIndex.mockResolvedValue([active])
    const { result } = renderBridge([], '/vault/other.md')

    await act(async () => { result.current.handleAgentFileModified('active.md') })

    expectDocumentIndexReloaded({ reloadFileIndex, reloadFolders })
    expect(removeActiveDocument).not.toHaveBeenCalled()
    expect(replaceActiveTab).not.toHaveBeenCalled()
  })

  it('keeps unsaved active note content intact while reloading agent changes', async () => {
    const fresh = makeEntry('/vault/active.md', 'Fresh active')
    reloadFileIndex.mockResolvedValue([fresh])
    const hasUnsaved = vi.fn((path: string) => path === '/vault/active.md')
    const { result } = renderBridge([], '/vault/active.md', { hasUnsavedChanges: hasUnsaved })

    await act(async () => { result.current.handleAgentFileModified('active.md') })

    expectDocumentIndexReloaded({ reloadFileIndex, reloadFolders })
    expect(removeActiveDocument).not.toHaveBeenCalled()
    expect(replaceActiveTab).not.toHaveBeenCalled()
  })

  it('handleAgentFilesChanged reloads document root-derived state without remounting the active note', async () => {
    const fresh = makeEntry('/vault/active.md', 'Fresh active')
    reloadFileIndex.mockResolvedValue([fresh])
    const { result } = renderBridge([], '/vault/active.md')

    await act(async () => { result.current.handleAgentFilesChanged() })

    expectDocumentIndexReloaded({ reloadFileIndex, reloadFolders })
    expect(removeActiveDocument).not.toHaveBeenCalled()
    expect(replaceActiveTab).not.toHaveBeenCalled()
  })
})
