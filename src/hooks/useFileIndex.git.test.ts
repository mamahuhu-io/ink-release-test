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

async function enableTauriMode() {
  mockIsTauri = true
  const tauri = await import('@tauri-apps/api/core')
  vi.mocked(tauri.invoke).mockImplementation((command: string, args?: Record<string, unknown>) =>
    backendInvokeFn(command, args),
  )
}

describe('useFileIndex', () => {
  beforeEach(() => {
    mockIsTauri = false
    backendInvokeFn.mockReset()
    backendInvokeFn.mockImplementation(defaultMockInvoke)
    window.history.replaceState({}, '', '/')
  })

  describe('loadGitHistory', () => {
    it('returns git commits for a file', async () => {
      const { result } = await renderDocumentRootLoader()

      let history: GitCommit[] = []
      await act(async () => {
        history = await result.current.loadGitHistory('/vault/note/hello.md')
      })

      expect(history).toHaveLength(1)
      expect(history[0].shortHash).toBe('abc1234')
    })

    it('returns empty array on error', async () => {
      backendInvokeFn.mockImplementation(buildDocumentRootLoaderMock({
        entries: [],
        modifiedFiles: [],
        failHistory: true,
      }))

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { result } = renderHook(() => useFileIndex('/vault'))

      let history: GitCommit[] = []
      await act(async () => {
        history = await result.current.loadGitHistory('/vault/note/hello.md')
      })

      expect(history).toEqual([])
      warnSpy.mockRestore()
    })
  })

  describe('loadDiff', () => {
    it('returns diff string for a file', async () => {
      const { result } = await renderDocumentRootLoader()

      let diff = ''
      await act(async () => {
        diff = await result.current.loadDiff('/vault/note/hello.md')
      })

      expect(diff).toContain('--- a/note.md')
    })
  })

  describe('loadDiffAtCommit', () => {
    it('returns diff for a specific commit', async () => {
      const { result } = await renderDocumentRootLoader()

      let diff = ''
      await act(async () => {
        diff = await result.current.loadDiffAtCommit('/vault/note/hello.md', 'abc1234')
      })

      expect(diff).toBe('diff for abc1234')
    })
  })

  describe('commitAndPush', () => {
    it('commits and pushes in mock mode', async () => {
      const { result } = await renderDocumentRootLoader()

      let response: { status: string; message: string } = { status: '', message: '' }
      await act(async () => {
        response = await result.current.commitAndPush('test commit')
      })

      expect(response.status).toBe('ok')
    })

    it('commits and pushes through the Tauri invoke path', async () => {
      await enableTauriMode()
      const { result } = renderHook(() => useFileIndex('/vault'))

      await waitForEntries(result)

      let response: { status: string; message: string } = { status: '', message: '' }
      await act(async () => {
        response = await result.current.commitAndPush('tauri commit')
      })

      expect(response.status).toBe('ok')
      expect(backendInvokeFn).toHaveBeenCalledWith('git_commit', {
        documentRootPath: '/vault',
        message: 'tauri commit',
      })
      expect(backendInvokeFn).toHaveBeenCalledWith('git_push', {
        documentRootPath: '/vault',
      })
    })

    it.each([
      {
        name: 'returns rejected status when push is rejected',
        pushResult: { status: 'rejected', message: 'Push rejected: remote has new commits. Pull first, then push.' },
        expectedStatus: 'rejected',
        expectedMessage: 'Pull first',
      },
      {
        name: 'returns network error status on network failure',
        pushResult: { status: 'network_error', message: 'Push failed: network error. Check your connection and try again.' },
        expectedStatus: 'network_error',
        expectedMessage: 'network error',
      },
    ])('$name', async ({ pushResult, expectedStatus, expectedMessage }) => {
      backendInvokeFn.mockImplementation(buildDocumentRootLoaderMock({
        modifiedFiles: [],
        pushResult,
      }))

      const { result } = await renderDocumentRootLoader()

      let response: { status: string; message: string } = { status: '', message: '' }
      await act(async () => {
        response = await result.current.commitAndPush('test commit')
      })

      expect(response.status).toBe(expectedStatus)
      expect(response.message).toContain(expectedMessage)
    })
  })

  describe('reloadFolders', () => {
    it('refreshes folder tree from backend', async () => {
      const folders = [{ name: 'projects', path: 'projects', children: [] }]
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.resolve(folders)
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = await renderDocumentRootLoader()

      expect(result.current.folders).toEqual(folders)

      const updatedFolders = [...folders, { name: 'journal', path: 'journal', children: [] }]
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (cmd === 'list_document_folders') return Promise.resolve(updatedFolders)
        return defaultMockInvoke(cmd)
      }) as typeof defaultMockInvoke)

      await act(async () => { await result.current.reloadFolders() })

      expect(result.current.folders).toEqual(updatedFolders)
    })

    it('returns an empty folder list when the refresh fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'get_modified_files') return Promise.resolve([])
        if (cmd === 'list_document_folders') return Promise.reject(new Error('no folders'))
        if (cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = renderHook(() => useFileIndex('/vault'))

      let folders: Array<{ name: string; path: string; children: [] }> = []
      await act(async () => {
        folders = await result.current.reloadFolders()
      })

      expect(folders).toEqual([])
      warnSpy.mockRestore()
    })
  })

  describe('loadModifiedFiles', () => {
    it('coalesces overlapping modified-file refreshes while git status is in flight', async () => {
      const firstStatus = createDeferred<ModifiedFile[]>()
      const secondStatus = createDeferred<ModifiedFile[]>()
      let statusCalls = 0
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'list_document_folders' || cmd === 'list_views') return Promise.resolve([])
        if (cmd === 'get_modified_files') {
          statusCalls += 1
          return statusCalls === 1 ? firstStatus.promise : secondStatus.promise
        }
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = renderHook(() => useFileIndex('/vault'))
      await waitForEntries(result)

      await act(async () => {
        void result.current.loadModifiedFiles()
        void result.current.loadModifiedFiles()
        await Promise.resolve()
      })

      expect(statusCalls).toBe(1)

      await act(async () => {
        firstStatus.resolve([])
        await Promise.resolve()
      })

      await waitFor(() => {
        expect(statusCalls).toBe(2)
      })

      await act(async () => {
        secondStatus.resolve(mockModifiedFiles)
        await Promise.resolve()
      })

      await waitForModifiedFiles(result)
    })

    it('refreshes modified files list', async () => {
      let statusCalls = 0
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'list_document_folders' || cmd === 'list_views') return Promise.resolve([])
        if (cmd === 'get_modified_files') {
          statusCalls += 1
          return Promise.resolve(statusCalls === 1 ? [] : mockModifiedFiles)
        }
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = renderHook(() => useFileIndex('/vault'))
      await waitForEntries(result)
      await waitFor(() => {
        expect(statusCalls).toBe(1)
      })

      await act(async () => {
        await result.current.loadModifiedFiles()
      })

      await waitForModifiedFiles(result)
      expect(statusCalls).toBe(2)
      expect(backendInvokeFn).toHaveBeenCalledWith('get_modified_files', { documentRootPath: '/vault', includeStats: false })
    })

    it('captures backend errors when modified files cannot be loaded', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      backendInvokeFn.mockImplementation(((cmd: string) => {
        if (isDocumentRootLoadCommand(cmd)) return Promise.resolve(mockEntries)
        if (cmd === 'get_modified_files') return Promise.reject('git unavailable')
        if (cmd === 'list_document_folders') return Promise.resolve([])
        if (cmd === 'list_views') return Promise.resolve([])
        return Promise.resolve(null)
      }) as typeof defaultMockInvoke)

      const { result } = renderHook(() => useFileIndex('/vault'))

      await waitFor(() => {
        expect(result.current.modifiedFiles).toEqual([])
        expect(result.current.modifiedFilesError).toBe('git unavailable')
      })
      expect(warnSpy).toHaveBeenCalledWith('Failed to load modified files:', 'git unavailable')

      warnSpy.mockRestore()
    })
  })

  describe('replaceEntry', () => {
    it('replaces an entry path and metadata in place', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => {
        result.current.replaceEntry('/vault/note/hello.md', {
          path: '/vault/note/renamed.md',
          filename: 'renamed.md',
          title: 'Renamed',
        })
      })

      expect(result.current.entries[0]).toEqual(expect.objectContaining({
        path: '/vault/note/renamed.md',
        filename: 'renamed.md',
        title: 'Renamed',
      }))
    })

    it('normalizes stale replacement metadata during reload-heavy note switching', async () => {
      const { result } = await renderDocumentRootLoader()

      act(() => {
        result.current.replaceEntry('/vault/note/hello.md', {
          path: '/vault/note/reloaded.md',
          title: undefined,
          filename: undefined,
          aliases: undefined,
          outgoingLinks: undefined,
          relationships: undefined,
          properties: undefined,
          snippet: undefined,
        } as unknown as Partial<FileEntry> & { path: string })
      })

      expect(result.current.entries[0]).toEqual(expect.objectContaining({
        path: '/vault/note/reloaded.md',
        filename: 'reloaded.md',
        title: 'reloaded',
        aliases: [],
        outgoingLinks: [],
        relationships: {},
        properties: {},
        snippet: '',
      }))
    })

    it('preserves entries reference when the old path does not exist', async () => {
      const { result } = await renderDocumentRootLoader()
      const entriesBefore = result.current.entries

      act(() => {
        result.current.replaceEntry('/vault/note/nonexistent.md', {
          path: '/vault/note/renamed.md',
          filename: 'renamed.md',
        })
      })

      expect(result.current.entries).toBe(entriesBefore)
    })
  })
})
