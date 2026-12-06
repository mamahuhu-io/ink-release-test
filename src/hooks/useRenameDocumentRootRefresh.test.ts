import { renderHook, act } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import type { DocumentActionsConfig } from './useDocumentActions'
import { useDocumentActions } from './useDocumentActions'
import { useDocumentRename } from './useDocumentRename'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))
vi.mock('./mockFrontmatterHelpers', () => ({
  updateMockFrontmatter: vi.fn().mockReturnValue('---\ntitle: New Title\n---\n# New Title\n'),
  deleteMockFrontmatterProperty: vi.fn().mockReturnValue('---\n---\n'),
}))

function makeEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: '/vault/old-title.md',
    filename: 'old-title.md',
    title: 'Old Title',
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
    outgoingLinks: [],
    template: null,
    sort: null,
    sidebarLabel: null,
    view: null,
    visible: null,
    properties: {},
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    hasH1: false,
    ...overrides,
  }
}

function mockRenameSuccess() {
  vi.mocked(mockInvoke).mockImplementation(async (command: string) => {
    if (command === "rename_document") return { new_path: '/vault/new-title.md', updated_files: 2 }
    if (command === 'read_document_source') return '---\ntitle: New Title\n---\n# New Title\n'
    return ''
  })
}

function makeRenameHookConfig(reloadDocumentRoot: () => Promise<unknown>) {
  return {
    entries: [makeEntry()],
    setToastMessage: vi.fn(),
    reloadDocumentRoot,
  } as Parameters<typeof useDocumentRename>[0] & { reloadDocumentRoot: typeof reloadDocumentRoot }
}

function makeRenameHookDeps() {
  return {
    tabs: [] as { entry: FileEntry; content: string }[],
    setTabs: vi.fn((update: (prev: { entry: FileEntry; content: string }[]) => { entry: FileEntry; content: string }[]) => update([])),
    activeTabPathRef: { current: null as string | null },
    handleSwitchTab: vi.fn(),
    updateTabContent: vi.fn(),
  }
}

function makeDocumentActionsConfig(reloadDocumentRoot: () => Promise<unknown>): DocumentActionsConfig & { reloadDocumentRoot: typeof reloadDocumentRoot } {
  return {
    addEntry: vi.fn(),
    removeEntry: vi.fn(),
    entries: [makeEntry()],
    setToastMessage: vi.fn(),
    updateEntry: vi.fn(),
    documentRootPath: '/vault',
    reloadDocumentRoot,
  }
}

describe('rename document root refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
    mockRenameSuccess()
  })

  it('reloads the document root after handleRenameNote completes', async () => {
    const reloadDocumentRoot = vi.fn().mockResolvedValue([])
    const { result } = renderHook(() => useDocumentRename(makeRenameHookConfig(reloadDocumentRoot), makeRenameHookDeps()))

    await act(async () => {
      await result.current.handleRenameDocument('/vault/old-title.md', 'New Title', '/vault', vi.fn())
    })

    expect(reloadDocumentRoot).toHaveBeenCalledTimes(1)
  })

  it('reloads the document root after title frontmatter rename completes', async () => {
    const reloadDocumentRoot = vi.fn().mockResolvedValue([])
    const config = makeDocumentActionsConfig(reloadDocumentRoot)
    const { result } = renderHook(() => useDocumentActions(config))

    await act(async () => {
      await result.current.handleSelectDocument(makeEntry())
    })

    await act(async () => {
      await result.current.handleUpdateFrontmatter('/vault/old-title.md', 'title', 'New Title')
    })

    expect(reloadDocumentRoot).toHaveBeenCalledTimes(1)
  })
})
