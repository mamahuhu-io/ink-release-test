import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileEntry } from '../../types'
import { loadSortPreferences, saveSortPreferences } from '../../utils/documentListHelpers'
import { useDocumentListSort } from './documentListHooks'

const storedValues = new Map<string, string>()
const localStorageMock = {
  getItem: vi.fn((key: string) => storedValues.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => { storedValues.set(key, value) }),
  removeItem: vi.fn((key: string) => { storedValues.delete(key) }),
  clear: vi.fn(() => { storedValues.clear() }),
}
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })

function makeEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: '/vault/note/a.md',
    filename: 'a.md',
    title: 'Alpha',
    isA: 'Project',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: 'Active',
    archived: false,
    modifiedAt: 1,
    createdAt: 1,
    fileSize: 100,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
    ...overrides,
  }
}

describe('document list sort persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorageMock.clear()
  })

  it('keeps stored list sorting local without writing type documents', async () => {
    const typeDocument = makeEntry({
      path: '/vault/types/project.md',
      filename: 'project.md',
      title: 'Project',
      isA: 'Type',
      sort: null,
    })
    const projectEntry = makeEntry()
    const onUpdateTypeSort = vi.fn()
    const updateEntry = vi.fn()

    saveSortPreferences({
      __list__: { option: 'title', direction: 'asc' },
    })

    const { result } = renderHook(() =>
      useDocumentListSort({
        entries: [typeDocument, projectEntry],
        selection: { kind: 'filter', filter: 'all' },
        modifiedPathSet: new Set<string>(),
        modifiedSuffixes: [],
        onUpdateTypeSort,
        updateEntry,
      }),
    )

    expect(onUpdateTypeSort).not.toHaveBeenCalled()
    expect(updateEntry).not.toHaveBeenCalled()

    act(() => {
      result.current.handleSortChange('__list__', 'modified', 'desc')
    })

    expect(onUpdateTypeSort).not.toHaveBeenCalled()
    expect(result.current.listSort).toBe('modified')
    expect(updateEntry).not.toHaveBeenCalled()
  })

  it('stores list sorting locally when no persistence target is available', () => {
    const entry = makeEntry({ isA: 'Note' })
    const { result } = renderHook(() =>
      useDocumentListSort({
        entries: [entry],
        selection: { kind: 'filter', filter: 'all' },
        modifiedPathSet: new Set<string>(),
        modifiedSuffixes: [],
      }),
    )

    act(() => {
      result.current.handleSortChange('__list__', 'title', 'asc')
    })

    expect(loadSortPreferences().__list__).toEqual({ option: 'title', direction: 'asc' })
  })

})
