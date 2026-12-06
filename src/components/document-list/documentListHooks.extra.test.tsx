import { useMultiSelectKeyboard } from './useMultiSelectKeyboard'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModifiedFile, FileEntry } from '../../types'
import {
  useChangeStatusResolver,
  useListPropertyPicker,
  useDocumentListInteractions,
  useDocumentListSearch,
} from './documentListHooks'

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
  }
})()

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
})

const {
  multiSelectState,
  documentListKeyboardState,
  prefetchDocumentContentMock,
  routeDocumentClickMock,
} = vi.hoisted(() => ({
  multiSelectState: {
    clear: vi.fn(),
    selectAll: vi.fn(),
    selectRange: vi.fn(),
    setAnchor: vi.fn(),
    isMultiSelecting: false,
  },
  documentListKeyboardState: {
    highlightedPath: null as string | null,
    handleKeyDown: vi.fn(),
    lastOptions: null as null | Record<string, unknown>,
  },
  prefetchDocumentContentMock: vi.fn(),
  routeDocumentClickMock: vi.fn(),
}))

vi.mock('../../hooks/useMultiSelect', () => ({
  useMultiSelect: () => multiSelectState,
}))

vi.mock('../../hooks/useDocumentListKeyboard', () => ({
  useDocumentListKeyboard: (options: Record<string, unknown>) => {
    documentListKeyboardState.lastOptions = options
    return {
      highlightedPath: documentListKeyboardState.highlightedPath,
      handleKeyDown: documentListKeyboardState.handleKeyDown,
    }
  },
}))

vi.mock('../../hooks/useTabManagement', () => ({
  prefetchDocumentContent: (entry: FileEntry) => prefetchDocumentContentMock(entry),
}))

vi.mock('./documentListUtils', async () => {
  const actual = await vi.importActual<typeof import('./documentListUtils')>('./documentListUtils')
  return {
    ...actual,
    routeDocumentClick: (...args: unknown[]) => routeDocumentClickMock(...args),
  }
})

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

function makeDeletedEntry(): FileEntry {
  return makeEntry({
    path: '/vault/note/deleted.md',
    filename: 'deleted.md',
    title: 'Deleted',
    __deletedDocumentPreview: true,
    __deletedRelativePath: 'note/deleted.md',
    __changeAddedLines: 0,
    __changeDeletedLines: 4,
    __changeBinary: false,
  } as Partial<FileEntry>)
}

describe('noteListHooks extra', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorageMock.clear()
    multiSelectState.isMultiSelecting = false
    documentListKeyboardState.highlightedPath = null
    documentListKeyboardState.lastOptions = null
    routeDocumentClickMock.mockImplementation((
      entry: FileEntry,
      _event: unknown,
      actions: { onReplace: (value: FileEntry) => void },
    ) => {
      actions.onReplace(entry)
    })
  })

  it('toggles search visibility and clears the search when closing it', () => {
    const { result } = renderHook(() => useDocumentListSearch())

    act(() => {
      result.current.toggleSearch()
      result.current.setSearch('  HELLO  ')
    })

    expect(result.current.searchVisible).toBe(true)
    expect(result.current.query).toBe('hello')

    act(() => {
      result.current.toggleSearch()
    })

    expect(result.current.searchVisible).toBe(false)
    expect(result.current.search).toBe('')
  })

  it('handles keyboard shortcuts for multi-select flows and ignores select-all in focused inputs', () => {
    const onDelete = vi.fn()

    multiSelectState.isMultiSelecting = true
    renderHook(() => useMultiSelectKeyboard({ multiSelect: multiSelectState as never, onBulkDelete: onDelete, enableActionShortcuts: true }))

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }))
    })
    expect(multiSelectState.clear).toHaveBeenCalled()

    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'a',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }))
    })
    expect(multiSelectState.selectAll).not.toHaveBeenCalled()

    input.blur()
    input.remove()

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'a',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }))
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'e',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }))
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Delete',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }))
    })

    expect(multiSelectState.selectAll).toHaveBeenCalledOnce()
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it('matches change status by relative path suffix and returns undefined outside the changes view', () => {
    const modifiedFiles: ModifiedFile[] = [
      { path: '/vault/changes/note/alpha.md', relativePath: 'note/alpha.md', status: 'deleted' },
    ]

    const enabled = renderHook(() => useChangeStatusResolver(true, modifiedFiles))
    expect(enabled.result.current('/mirror/worktree/note/alpha.md')).toBe('deleted')

    const disabled = renderHook(() => useChangeStatusResolver(false, modifiedFiles))
    expect(disabled.result.current('/vault/changes/note/alpha.md')).toBeUndefined()
  })

  it('returns undefined for change-status lookups that do not match any modified file', () => {
    const modifiedFiles: ModifiedFile[] = [
      { path: '/vault/note/a.md', relativePath: 'note/a.md', status: 'modified' },
    ]
    const { result } = renderHook(() => useChangeStatusResolver(true, modifiedFiles))

    expect(result.current('/vault/note/a.md')).toBe('modified')
    expect(result.current('/vault/note/missing.md')).toBeUndefined()
  })

  it('keeps type property display read-only', () => {
    const typeDocument = makeEntry({
      path: '/vault/types/project.md',
      filename: 'project.md',
      title: 'Project',
      isA: 'Type',
      listPropertiesDisplay: ['status'],
    })
    const projectEntry = makeEntry({
      properties: { priority: 'High' },
      relationships: { related_to: ['Beta'] },
    })
    const onUpdateTypeSort = vi.fn()

    const { result } = renderHook(() =>
      useListPropertyPicker({
        entries: [typeDocument, projectEntry],
        selection: { kind: 'filter', filter: 'all' },
        typeDocument,
        typeEntryMap: { Project: typeDocument },
        onUpdateTypeSort,
      }),
    )

    expect(result.current.propertyPicker).toBeNull()

    act(() => {
      result.current.propertyPicker?.onSave(['status', 'priority'])
    })

    expect(onUpdateTypeSort).not.toHaveBeenCalled()
  })

  it('routes deleted-note interactions through the deleted preview handlers and auto-triggers diffs for live changes', () => {
    vi.useFakeTimers()
    const deletedEntry = makeDeletedEntry()
    const liveEntry = makeEntry({ path: '/vault/note/live.md', filename: 'live.md', title: 'Live' })
    const imageEntry = makeEntry({
      path: '/vault/assets/photo.png',
      filename: 'photo.png',
      title: 'photo.png',
      fileKind: 'binary',
    })
    const onReplaceActiveTab = vi.fn()
    const onOpenDeletedDocument = vi.fn()
    const onAutoTriggerDiff = vi.fn()

    const { result } = renderHook(() =>
      useDocumentListInteractions({
        searched: [deletedEntry, liveEntry],
        selectedDocumentPath: deletedEntry.path,
        selection: { kind: 'filter', filter: 'changes' },
        documentListFilter: 'open',
        isChangesView: true,
        searchVisible: false,
        toggleSearch: vi.fn(),
        onReplaceActiveTab,
        onOpenDeletedDocument,
        onAutoTriggerDiff,
        openContextMenuForEntry: vi.fn(),
        onCreateDocument: vi.fn(),
      }),
    )

    const keyboardOptions = documentListKeyboardState.lastOptions as {
      onOpen: (entry: FileEntry) => void
      onPrefetch: (entry: FileEntry) => void
    }

    act(() => {
      keyboardOptions.onOpen(deletedEntry)
      keyboardOptions.onPrefetch(liveEntry)
      keyboardOptions.onPrefetch(imageEntry)
      routeDocumentClickMock.mockImplementationOnce((
        entry: FileEntry,
        _event: unknown,
        actions: { onModifiedOpen?: (value: FileEntry) => void },
      ) => {
        actions.onModifiedOpen?.(entry)
      })
      result.current.handleClickDocument(deletedEntry, {} as React.MouseEvent)
      result.current.handleClickDocument(liveEntry, {} as React.MouseEvent)
      vi.advanceTimersByTime(50)
    })

    expect(onOpenDeletedDocument).toHaveBeenCalledWith(deletedEntry)
    expect(onReplaceActiveTab).toHaveBeenCalledWith(liveEntry)
    expect(onAutoTriggerDiff).toHaveBeenCalledOnce()
    expect(prefetchDocumentContentMock).toHaveBeenCalledWith(liveEntry)
    expect(prefetchDocumentContentMock).not.toHaveBeenCalledWith(imageEntry)

    vi.useRealTimers()
  })

  it('opens live documents with the primary modifier and routes deleted clicks through the deleted preview action', async () => {
    const deletedEntry = makeDeletedEntry()
    const liveEntry = makeEntry({ path: '/vault/note/live.md', filename: 'live.md', title: 'Live' })
    const onReplaceActiveTab = vi.fn(async () => {})
    const onOpenDeletedDocument = vi.fn()

    routeDocumentClickMock.mockImplementation((
      _entry: FileEntry,
      _event: unknown,
      actions: { onModifiedOpen: () => void },
    ) => {
      actions.onModifiedOpen()
    })

    const { result } = renderHook(() =>
      useDocumentListInteractions({
        searched: [deletedEntry, liveEntry],
        selectedDocumentPath: liveEntry.path,
        selection: { kind: 'filter', filter: 'changes' },
        documentListFilter: 'open',
        isChangesView: true,
        searchVisible: false,
        toggleSearch: vi.fn(),
        onReplaceActiveTab,
        onOpenDeletedDocument,
        openContextMenuForEntry: vi.fn(),
        onCreateDocument: vi.fn(),
      }),
    )

    const keyboardOptions = documentListKeyboardState.lastOptions as {
      onModifiedOpen: (entry: FileEntry) => Promise<void>
    }

    await act(async () => {
      await keyboardOptions.onModifiedOpen(deletedEntry)
      await keyboardOptions.onModifiedOpen(liveEntry)
      result.current.handleClickDocument(deletedEntry, {} as React.MouseEvent)
    })

    expect(onReplaceActiveTab).toHaveBeenCalledWith(liveEntry)
    expect(onOpenDeletedDocument).toHaveBeenCalledWith(deletedEntry)
  })
})
