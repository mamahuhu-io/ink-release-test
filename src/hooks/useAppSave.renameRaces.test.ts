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

function makeWorkspace(path: string, alias = 'workspace'): NonNullable<FileEntry['workspace']> {
  return {
    id: alias,
    label: alias,
    alias,
    path,
    shortLabel: alias.slice(0, 2).toUpperCase(),
    color: null,
    icon: null,
    available: true,
  }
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

  it('tracks filename renames so follow-up saves do not recreate the old path', async () => {
    vi.useFakeTimers()
    vi.mocked(isTauri).mockReturnValue(true)

    const oldPath = '/vault/fresh-title.md'
    const newPath = '/vault/manual-name.md'
    const entry = makeEntry(oldPath, 'Fresh Title', 'fresh-title.md')

    vi.mocked(invoke).mockImplementation(async (command: string) => {
      if (command === 'save_document_source') return undefined
      return undefined
    })

    deps.handleRenameFilename.mockImplementation(async (path, newFilenameStem, documentRootPath, onEntryRenamed) => {
      expect(path).toBe(oldPath)
      expect(newFilenameStem).toBe('manual-name')
      expect(documentRootPath).toBe('/vault')
      onEntryRenamed(path, { path: newPath, filename: 'manual-name.md', title: 'Fresh Title' }, '# Fresh Title\n\nBody')
    })

    const { result } = renderSave({
      tabs: [{ entry, content: '# Fresh Title\n\nBody' }],
      activeTabPath: oldPath,
      unsavedPaths: new Set([oldPath]),
    })

    await act(async () => {
      await result.current.handleFilenameRename(oldPath, 'manual-name')
    })

    await act(async () => {
      result.current.handleContentChange(oldPath, '# Fresh Title\n\nBody\n\nMore text')
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS)
    })

    const saveCalls = vi.mocked(invoke).mock.calls.filter(([command]) => command === 'save_document_source')
    expect(saveCalls.at(-1)).toEqual([
      'save_document_source',
      { path: newPath, content: '# Fresh Title\n\nBody\n\nMore text' },
    ])
    expect(saveCalls).not.toContainEqual([
      'save_document_source',
      { path: oldPath, content: '# Fresh Title\n\nBody\n\nMore text' },
    ])
    expect(deps.replaceEntry).toHaveBeenCalledWith(
      oldPath,
      expect.objectContaining({ path: newPath, filename: 'manual-name.md' }),
      '# Fresh Title\n\nBody',
    )
  })

  it('routes macOS alias-path editor saves to the renamed path', async () => {
    vi.useFakeTimers()
    vi.mocked(isTauri).mockReturnValue(true)

    const oldPath = '/tmp/vault/fresh-title.md'
    const aliasOldPath = '/private/tmp/vault/fresh-title.md'
    const newPath = '/tmp/vault/manual-name.md'
    const entry = makeEntry(oldPath, 'Fresh Title', 'fresh-title.md')

    vi.mocked(invoke).mockImplementation(async (command: string) => {
      if (command === 'save_document_source') return undefined
      return undefined
    })

    deps.handleRenameFilename.mockImplementation(async (path, newFilenameStem, documentRootPath, onEntryRenamed) => {
      expect(path).toBe(oldPath)
      expect(newFilenameStem).toBe('manual-name')
      expect(documentRootPath).toBe('/tmp/vault')
      onEntryRenamed(path, { path: newPath, filename: 'manual-name.md', title: 'Fresh Title' }, '# Fresh Title\n\nBody')
    })

    const { result } = renderSave({
      resolvedPath: '/tmp/vault',
      tabs: [{ entry, content: '# Fresh Title\n\nBody' }],
      activeTabPath: oldPath,
      unsavedPaths: new Set([oldPath]),
    })

    await act(async () => {
      await result.current.handleFilenameRename(oldPath, 'manual-name')
    })

    await act(async () => {
      result.current.handleContentChange(aliasOldPath, '# Fresh Title\n\nBody\n\nAlias edit')
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS)
    })

    const saveCalls = vi.mocked(invoke).mock.calls.filter(([command]) => command === 'save_document_source')
    expect(saveCalls.at(-1)).toEqual([
      'save_document_source',
      { path: newPath, content: '# Fresh Title\n\nBody\n\nAlias edit' },
    ])
    expect(saveCalls).not.toContainEqual([
      'save_document_source',
      { path: aliasOldPath, content: '# Fresh Title\n\nBody\n\nAlias edit' },
    ])
  })

  it('passes the active tab workspace path to manual filename renames', async () => {
    vi.mocked(isTauri).mockReturnValue(true)

    const oldPath = '/team/fresh-title.md'
    const newPath = '/team/manual-name.md'
    const entry = {
      ...makeEntry(oldPath, 'Fresh Title', 'fresh-title.md'),
      workspace: makeWorkspace('/team', 'team'),
    }

    deps.handleRenameFilename.mockImplementation(async (path, newFilenameStem, documentRootPath, onEntryRenamed) => {
      expect(path).toBe(oldPath)
      expect(newFilenameStem).toBe('manual-name')
      expect(documentRootPath).toBe('/team')
      onEntryRenamed(path, { path: newPath, filename: 'manual-name.md', title: 'Fresh Title' }, '# Fresh Title\n')
    })

    const { result } = renderSave({
      resolvedPath: '/personal',
      tabs: [{ entry, content: '# Fresh Title\n' }],
      activeTabPath: oldPath,
    })

    await act(async () => {
      await result.current.handleFilenameRename(oldPath, 'manual-name')
    })

    expect(deps.handleRenameFilename).toHaveBeenCalledWith(
      oldPath,
      'manual-name',
      '/team',
      expect.any(Function),
    )
  })

  it('does not run markdown title-sync renames for non-markdown text files', async () => {
    vi.mocked(isTauri).mockReturnValue(true)

    const viewPath = '/vault/views/active-projects.yml'
    const viewContent = 'name: Active Projects\nicon: rocket\ncolor: blue\n'
    const viewEntry = {
      ...makeEntry(viewPath, 'Active Projects', 'active-projects.yml'),
      fileKind: 'text' as const,
    }

    const { result } = renderSave({
      tabs: [{ entry: viewEntry, content: viewContent }],
      activeTabPath: viewPath,
      unsavedPaths: new Set([viewPath]),
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(vi.mocked(invoke)).toHaveBeenCalledWith('save_document_source', {
      path: viewPath,
      content: viewContent,
    })
    expect(deps.handleRenameDocument).not.toHaveBeenCalled()
  })

  it('does not rename an existing markdown note when Cmd+S saves a desynced H1/title state', async () => {
    vi.mocked(isTauri).mockReturnValue(true)

    const filePath = '/vault/note-b.md'
    const documentContent = '# Breadcrumb Sync Target\n\nBody'
    const entry = makeEntry(filePath, 'Breadcrumb Sync Target', 'note-b.md')

    const { result } = renderSave({
      tabs: [{ entry, content: documentContent }],
      activeTabPath: filePath,
      unsavedPaths: new Set([filePath]),
    })

    await act(async () => {
      await result.current.handleSave()
    })

    expect(vi.mocked(invoke)).toHaveBeenCalledWith('save_document_source', {
      path: filePath,
      content: documentContent,
    })
    expect(deps.handleRenameDocument).not.toHaveBeenCalled()
  })
})

