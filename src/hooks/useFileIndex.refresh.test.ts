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

function isDocumentRootLoadCommand(cmd: string) {
  return cmd === 'list_document_files' || cmd === 'refresh_document_index'
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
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

  describe('reloadDocumentRoot', () => {
    it('reports reload progress while refresh_document_index is pending', async () => {
      const reload = createDeferred<FileEntry[]>()
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_document_files') return Promise.resolve(mockEntries)
        if (cmd === 'refresh_document_index') return reload.promise
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.resolve([])
        if (cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()

      let pendingReload: Promise<FileEntry[]> | null = null
      act(() => {
        pendingReload = result.current.reloadDocumentRoot()
      })

      expect(result.current.isReloading).toBe(true)

      await act(async () => {
        reload.resolve(mockEntries)
        await pendingReload
      })

      expect(result.current.isReloading).toBe(false)
    })

    it('serializes overlapping document root reloads and runs one trailing reload', async () => {
      const firstReload = createDeferred<FileEntry[]>()
      const secondReload = createDeferred<FileEntry[]>()
      let reloadCalls = 0
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_document_files') return Promise.resolve(mockEntries)
        if (cmd === 'refresh_document_index') {
          reloadCalls += 1
          return reloadCalls === 1 ? firstReload.promise : secondReload.promise
        }
        if (cmd === 'get_modified_files' || cmd === 'list_document_folders' || cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()

      let firstReloadPromise: Promise<FileEntry[]> | undefined
      await act(async () => {
        firstReloadPromise = result.current.reloadDocumentRoot()
        void result.current.reloadDocumentRoot()
        await Promise.resolve()
      })

      expect(reloadCalls).toBe(1)

      await act(async () => {
        firstReload.resolve([mockEntries[0]])
        await firstReloadPromise
      })

      await waitFor(() => {
        expect(reloadCalls).toBe(2)
      })

      await act(async () => {
        secondReload.resolve([
          { ...mockEntries[0], path: '/vault/note/trailing.md', filename: 'trailing.md', title: 'Trailing' },
        ])
        await Promise.resolve()
      })

      await waitFor(() => {
        expect(result.current.entries[0]?.title).toBe('Trailing')
      })
    })

    it('refreshes entries from refresh_document_index and reloads modified files', async () => {
      const reloadedEntry = {
        ...mockEntries[0],
        path: '/vault/note/reloaded.md',
        filename: 'reloaded.md',
        title: 'Reloaded',
      }

      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_document_files') return Promise.resolve(mockEntries)
        if (cmd === 'refresh_document_index') return Promise.resolve([reloadedEntry])
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.resolve([])
        if (cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()

      let entries: FileEntry[] = []
      await act(async () => {
        entries = await result.current.reloadDocumentRoot()
      })

      expect(entries.map((entry) => entry.title)).toEqual(['Reloaded'])
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Reloaded'])
      expect(result.current.modifiedFiles).toEqual([])
    })

    it('returns an empty list when reloading the document root fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'refresh_document_index') return Promise.reject(new Error('reload failed'))
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.resolve([])
        if (cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()

      let entries: FileEntry[] = []
      await act(async () => {
        entries = await result.current.reloadDocumentRoot()
      })

      expect(entries).toEqual([])
      expect(result.current.entries).toEqual(mockEntries)
      warnSpy.mockRestore()
    })

    it('clears stale entries and marks the document root unavailable when the active document root disappears', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const initialViews = [{
        filename: 'work.yml',
        definition: {
          name: 'Work',
          icon: null,
          color: null,
          order: null,
          sort: null,
          filters: { all: [] },
        },
      }]
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_document_files') return Promise.resolve(mockEntries)
        if (cmd === 'refresh_document_index') return Promise.reject(new Error('No such file or directory'))
        if (cmd === 'check_document_root_exists') return Promise.resolve(false)
        if (cmd === 'get_modified_files') return Promise.resolve(mockModifiedFiles)
        if (cmd === 'list_document_folders') return Promise.resolve([{ name: 'note', path: '/vault/note', children: [] }])
        if (cmd === 'list_views') return Promise.resolve(initialViews)
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()
      await waitFor(() => expect(result.current.views).toHaveLength(1))

      let entries: FileEntry[] = []
      await act(async () => {
        entries = await result.current.reloadDocumentRoot()
      })

      expect(entries).toEqual([])
      expect(result.current.entries).toEqual([])
      expect(result.current.folders).toEqual([])
      expect(result.current.views).toEqual([])
      expect(result.current.modifiedFiles).toEqual([])
      expect(result.current.unavailableDocumentRootPath).toBe('/vault')
      warnSpy.mockRestore()
    })
  })

  describe('reloadViews', () => {
    it('refreshes views and falls back to an empty array when they are unavailable', async () => {
      const initialViews = [{
        filename: 'work.view',
        definition: {
          name: 'Work',
          icon: null,
          color: null,
          sort: null,
          filters: { all: [] },
        },
      }]
      const updatedViews = [{
        filename: 'projects.view',
        definition: {
          name: 'Projects',
          icon: null,
          color: null,
          sort: null,
          filters: { all: [] },
        },
      }]

      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.resolve([])
        if (cmd === 'list_views') return Promise.resolve(initialViews)
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()
      expect(result.current.views).toEqual(initialViews)

      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_views') return Promise.resolve(updatedViews)
        return defaultMockInvoke(cmd)
      }) as typeof defaultMockInvoke)

      await act(async () => {
        const views = await result.current.reloadViews()
        expect(views).toEqual(updatedViews)
      })
      expect(result.current.views).toEqual(updatedViews)

      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_views') return Promise.reject(new Error('views unavailable'))
        return defaultMockInvoke(cmd)
      }) as typeof defaultMockInvoke)

      await act(async () => {
        const views = await result.current.reloadViews()
        expect(views).toEqual([])
      })
    })
  })
})
