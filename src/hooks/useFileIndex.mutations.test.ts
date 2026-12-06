import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { FileEntry, ModifiedFile, GitCommit } from '../types'
import { useFileIndex } from './useFileIndex'

const mockEntries: FileEntry[] = [
  {
    path: '/vault/note/hello.md', filename: 'hello.md', title: 'Hello',
    isA: 'Note', aliases: [], belongsTo: [], relatedTo: [],
    status: 'Active',
    archived: false,
    modifiedAt: 1700000000, createdAt: 1700000000, fileSize: 100,
    snippet: '', wordCount: 0, relationships: {}, icon: null, color: null, order: null, template: null, sort: null, outgoingLinks: [],
    sidebarLabel: null, view: null, visible: null, organized: false, favorite: false, favoriteIndex: null,
    listPropertiesDisplay: [], properties: {}, hasH1: false,
  },
]

const mockContent: Record<string, string> = {
  '/vault/note/hello.md': '---\ntitle: Hello\n---\n\n# Hello\n',
}

const mockModifiedFiles: ModifiedFile[] = [
  { path: '/vault/note/hello.md', relativePath: 'note/hello.md', status: 'modified' },
]

const mockGitHistory: GitCommit[] = [
  { hash: 'abc1234567', shortHash: 'abc1234', message: 'initial commit', author: 'luca', date: 1700000000 },
]

type MockCommandHandler = (args?: Record<string, unknown>) => unknown

const defaultMockHandlers: Record<string, MockCommandHandler> = {
  list_document_files: () => mockEntries,
  refresh_document_index: () => mockEntries,
  get_all_content: () => mockContent,
  get_modified_files: () => mockModifiedFiles,
  get_file_history: () => mockGitHistory,
  get_file_diff: () => '--- a/note.md\n+++ b/note.md',
  get_file_diff_at_commit: (args) => `diff for ${(args as Record<string, string>)?.commitHash}`,
  git_commit: () => 'committed',
  git_push: () => ({ status: 'ok', message: 'Pushed to remote' }),
}

function defaultMockInvoke(cmd: string, args?: Record<string, unknown>) {
  const handler = Reflect.get(defaultMockHandlers, cmd) as ((args?: Record<string, unknown>) => unknown) | undefined
  return Promise.resolve(handler ? handler(args) : null)
}

let mockIsTauri = false
const backendInvokeFn = vi.fn(defaultMockInvoke)

function buildDocumentRootLoaderMock(options: {
  entries?: FileEntry[]
  modifiedFiles?: ModifiedFile[]
  pushResult?: { status: string; message: string }
  failHistory?: boolean
} = {}) {
  const {
    entries = mockEntries,
    modifiedFiles = mockModifiedFiles,
    pushResult,
    failHistory = false,
  } = options

  const handlers = new Map<string, MockCommandHandler>([
    ['list_document_files', () => Promise.resolve(entries)],
    ['refresh_document_index', () => Promise.resolve(entries)],
    ['get_modified_files', () => Promise.resolve(modifiedFiles)],
    ['list_document_folders', () => Promise.resolve([])],
    ['list_views', () => Promise.resolve([])],
  ])
  if (failHistory) handlers.set('get_file_history', () => Promise.reject(new Error('fail')))
  if (pushResult) handlers.set('git_push', () => Promise.resolve(pushResult))
  return ((cmd: string, args?: Record<string, unknown>) => {
    const handler = handlers.get(cmd)
    return handler ? handler(args) : defaultMockInvoke(cmd, args)
  }) as typeof defaultMockInvoke
}

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (cmd: string, args?: Record<string, unknown>) => backendInvokeFn(cmd, args),
}))

async function waitForEntries(
  result: { current: ReturnType<typeof useFileIndex> },
  length = 1,
) {
  await waitFor(() => {
    expect(result.current.entries).toHaveLength(length)
  })
}

async function waitForModifiedFiles(
  result: { current: ReturnType<typeof useFileIndex> },
  length = 1,
) {
  await waitFor(() => {
    expect(result.current.modifiedFiles).toHaveLength(length)
  })
}

/** Render the document root loader hook and wait for initial data to load. */
async function renderDocumentRootLoader() {
  const hook = renderHook(() => useFileIndex('/vault'))
  await waitForEntries(hook.result)
  return hook
}

describe('useFileIndex', () => {
  beforeEach(() => {
    mockIsTauri = false
    backendInvokeFn.mockReset()
    backendInvokeFn.mockImplementation(defaultMockInvoke)
    window.history.replaceState({}, '', '/')
  })

  describe('addEntry', () => {
    it('prepends new entry', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/new.md', filename: 'new.md', title: 'New Note' }

      act(() => { result.current.addEntry(newEntry) })

      expect(result.current.entries).toHaveLength(2)
      expect(result.current.entries[0].title).toBe('New Note')
    })

    it('ignores duplicate entry with same path', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/new.md', filename: 'new.md', title: 'New Note' }

      act(() => {
        result.current.addEntry(newEntry)
        result.current.addEntry(newEntry)
      })

      expect(result.current.entries).toHaveLength(2)
    })
  })

  describe('removeEntry', () => {
    it('removes entry by path', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => { result.current.removeEntry('/vault/note/hello.md') })

      expect(result.current.entries).toHaveLength(0)
    })

    it('is a no-op for non-existent paths', async () => {
      const { result } = await renderDocumentRootLoader()
      const entriesBefore = result.current.entries

      act(() => { result.current.removeEntry('/vault/note/nonexistent.md') })

      expect(result.current.entries).toHaveLength(1)
      expect(result.current.entries).toBe(entriesBefore)
    })
  })

  describe('removeEntries', () => {
    it('removes multiple entries in one state update', async () => {
      const { result } = await renderDocumentRootLoader()
      const secondEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/second.md', filename: 'second.md', title: 'Second' }

      act(() => {
        result.current.addEntry(secondEntry)
        result.current.removeEntries(['/vault/note/hello.md', '/vault/note/second.md'])
      })

      expect(result.current.entries).toHaveLength(0)
    })

    it('preserves entries reference when none of the paths exist', async () => {
      const { result } = await renderDocumentRootLoader()
      const entriesBefore = result.current.entries

      act(() => { result.current.removeEntries(['/vault/note/nonexistent.md']) })

      expect(result.current.entries).toBe(entriesBefore)
    })
  })

  describe('updateEntry', () => {
    it('patches an existing entry by path', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => { result.current.updateEntry('/vault/note/hello.md', { archived: true, status: 'Done' }) })

      expect(result.current.entries[0].archived).toBe(true)
      expect(result.current.entries[0].status).toBe('Done')
    })

    it('preserves entries reference when path does not exist (no-op)', async () => {
      const { result } = await renderDocumentRootLoader()
      const entriesBefore = result.current.entries

      act(() => { result.current.updateEntry('/vault/note/nonexistent.md', { archived: true }) })

      expect(result.current.entries).toBe(entriesBefore)
    })

    it('keeps entry metadata safe when a stale reload patch has undefined fields', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => {
        result.current.updateEntry('/vault/note/hello.md', {
          title: undefined,
          filename: undefined,
          aliases: undefined,
          outgoingLinks: undefined,
          relationships: undefined,
          properties: undefined,
          snippet: undefined,
        } as unknown as Partial<FileEntry>)
      })

      expect(result.current.entries[0]).toEqual(expect.objectContaining({
        title: 'hello',
        filename: 'hello.md',
        aliases: [],
        outgoingLinks: [],
        relationships: {},
        properties: {},
        snippet: '',
      }))
    })
  })

  describe('getNoteStatus', () => {
    it('returns modified for git-modified files', async () => {
      const { result } = renderHook(() => useFileIndex('/vault'))

      await waitFor(() => {
        expect(result.current.modifiedFiles).toHaveLength(1)
      })

      expect(result.current.getDocumentStatus('/vault/note/hello.md')).toBe('modified')
      expect(result.current.getDocumentStatus('/vault/note/other.md')).toBe('clean')
    })

    it('returns new for freshly added entries', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/brand-new.md', filename: 'brand-new.md', title: 'Brand New' }

      act(() => { result.current.addEntry(newEntry) })

      expect(result.current.getDocumentStatus('/vault/note/brand-new.md')).toBe('new')
    })

    it.each([
      {
        name: 'returns new for git-untracked files (saved but not committed)',
        path: '/vault/note/brand-new.md',
        relativePath: 'note/brand-new.md',
        status: 'untracked',
      },
      {
        name: 'returns new for git-added files (staged but not committed)',
        path: '/vault/note/staged.md',
        relativePath: 'note/staged.md',
        status: 'added',
      },
      {
        name: 'treats untracked files as new (green dot, not orange)',
        path: '/vault/note/hello.md',
        relativePath: 'note/hello.md',
        status: 'untracked',
      },
    ])('$name', async ({ path, relativePath, status }) => {
      backendInvokeFn.mockImplementation(buildDocumentRootLoaderMock({
        modifiedFiles: [{ path, relativePath, status }],
      }))

      const { result } = renderHook(() => useFileIndex('/vault'))

      await waitForModifiedFiles(result)

      expect(result.current.getDocumentStatus(path)).toBe('new')
    })

    it('new status takes priority over git modified', async () => {
      // If a path is both new and in modifiedFiles, it should show as new
      backendInvokeFn.mockImplementation(buildDocumentRootLoaderMock({
        modifiedFiles: [
          { path: '/vault/note/new.md', relativePath: 'note/new.md', status: 'modified' },
        ],
      }))

      const { result } = renderHook(() => useFileIndex('/vault'))

      await waitFor(() => {
        expect(result.current.modifiedFiles).toHaveLength(1)
      })

      const newEntry: FileEntry = {
        ...mockEntries[0],
        path: '/vault/note/new.md',
        filename: 'new.md',
        title: 'New',
      }

      act(() => {
        result.current.addEntry(newEntry)
      })

      expect(result.current.getDocumentStatus('/vault/note/new.md')).toBe('new')
    })

    it('returns unsaved for paths in unsavedPaths', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/draft.md', filename: 'draft.md', title: 'Draft' }

      act(() => {
        result.current.addEntry(newEntry)
        result.current.trackUnsaved('/vault/note/draft.md')
      })

      expect(result.current.getDocumentStatus('/vault/note/draft.md')).toBe('unsaved')
    })

    it('unsaved has higher priority than new', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/draft.md', filename: 'draft.md', title: 'Draft' }

      act(() => {
        result.current.addEntry(newEntry)
        result.current.trackUnsaved('/vault/note/draft.md')
      })

      // addEntry also calls trackNew, so path is in both newPaths and unsavedPaths
      expect(result.current.getDocumentStatus('/vault/note/draft.md')).toBe('unsaved')
    })

    it('clearUnsaved transitions from unsaved to new', async () => {
      const { result } = await renderDocumentRootLoader()
      const newEntry: FileEntry = { ...mockEntries[0], path: '/vault/note/draft.md', filename: 'draft.md', title: 'Draft' }

      act(() => {
        result.current.addEntry(newEntry)
        result.current.trackUnsaved('/vault/note/draft.md')
      })

      expect(result.current.getDocumentStatus('/vault/note/draft.md')).toBe('unsaved')

      act(() => { result.current.clearUnsaved('/vault/note/draft.md') })

      expect(result.current.getDocumentStatus('/vault/note/draft.md')).toBe('new')
    })

    it('keeps unsaved state stable when repeated edits do not change tracked paths', async () => {
      const { result } = await renderDocumentRootLoader()
      const path = '/vault/note/draft.md'

      act(() => { result.current.trackUnsaved(path) })
      const trackedPaths = result.current.unsavedPaths

      act(() => { result.current.trackUnsaved(path) })

      expect(result.current.unsavedPaths).toBe(trackedPaths)

      act(() => { result.current.clearUnsaved(path) })
      const clearedPaths = result.current.unsavedPaths

      act(() => { result.current.clearUnsaved(path) })

      expect(result.current.unsavedPaths).toBe(clearedPaths)
    })

    it('tracks and clears pendingSave states separately from unsaved/new markers', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => {
        result.current.addPendingSave('/vault/note/hello.md')
      })
      expect(result.current.getDocumentStatus('/vault/note/hello.md')).toBe('pendingSave')

      act(() => {
        result.current.removePendingSave('/vault/note/hello.md')
      })
      expect(result.current.getDocumentStatus('/vault/note/hello.md')).toBe('modified')
    })
  })
})
