import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { FileEntry, ModifiedFile, GitCommit, FolderNode } from '../types'
import { useFileIndex, resolveDocumentStatus } from './useFileIndex'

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
const EMPTY_ARRAY_COMMANDS = new Set(['get_modified_files', 'list_document_folders', 'list_views'])

function isDocumentRootLoadCommand(cmd: string) {
  return cmd === 'list_document_files' || cmd === 'refresh_document_index'
}

function entryAt(path: string, title: string, metadata: Partial<FileEntry> = {}): FileEntry {
  return {
    ...mockEntries[0],
    path,
    filename: path.split('/').pop() ?? 'note.md',
    title,
    ...metadata,
  }
}

function mockCachedStartupEntries(cachedPath: string, freshPath: string, metadata: Partial<FileEntry> = {}) {
  backendInvokeFn.mockImplementation(((cmd: string) => {
    if (cmd === 'list_document_files') return Promise.resolve([entryAt(cachedPath, 'Cached', metadata)])
    if (cmd === 'refresh_document_index') return Promise.resolve([entryAt(freshPath, 'Fresh', metadata)])
    if (EMPTY_ARRAY_COMMANDS.has(cmd)) return Promise.resolve([])
    return Promise.resolve(null)
  }) as typeof defaultMockInvoke)
}

function commandPath(args?: Record<string, unknown>): string | undefined {
  const value = args?.path
  return typeof value === 'string' ? value : undefined
}

function buildReloadDocumentRootPathMock(loads: Record<string, Promise<FileEntry[]>>) {
  const pendingLoads = new Map(Object.entries(loads))
  return ((cmd: string, args?: Record<string, unknown>) => {
    const path = commandPath(args)
    if (cmd === 'refresh_document_index' && path) return pendingLoads.get(path) ?? Promise.resolve([])
    if (EMPTY_ARRAY_COMMANDS.has(cmd)) return Promise.resolve([])
    return Promise.resolve(null)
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

  it('loads entries on mount', async () => {
    const { result } = await renderDocumentRootLoader()

    expect(result.current.entries[0].title).toBe('Hello')
  })

  it('normalizes missing entry and view string metadata from document root load', async () => {
    backendInvokeFn.mockImplementation(((cmd: string) => {
      if (isDocumentRootLoadCommand(cmd)) {
        return Promise.resolve([
          {
            path: '/vault/note/missing-title.md',
            filename: undefined,
            title: undefined,
            aliases: undefined,
            outgoingLinks: undefined,
            relationships: undefined,
            properties: undefined,
          },
        ])
      }
      if (cmd === 'list_views') return Promise.resolve([{ filename: undefined, definition: {} }])
      if (cmd === 'get_modified_files') return Promise.resolve([])
      if (cmd === 'list_document_folders') return Promise.resolve([])
      return Promise.resolve(null)
    }) as typeof defaultMockInvoke)

    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitForEntries(result)
    await waitFor(() => {
      expect(result.current.views).toHaveLength(1)
    })

    expect(result.current.entries[0]).toMatchObject({
      path: '/vault/note/missing-title.md',
      filename: 'missing-title.md',
      title: 'missing-title',
      aliases: [],
      outgoingLinks: [],
      relationships: {},
      properties: {},
    })
    expect(result.current.views[0]).toMatchObject({
      filename: 'view-1.yml',
      definition: {
        name: 'View 1',
        icon: null,
        color: null,
        sort: null,
        filters: { all: [] },
      },
    })
  })

  it('reports initial document root loading until the note scan resolves', async () => {
    const entriesLoad = createDeferred<FileEntry[]>()
    backendInvokeFn.mockImplementation(((cmd: string) => {
      if (isDocumentRootLoadCommand(cmd)) return entriesLoad.promise
      if (cmd === 'get_modified_files') return Promise.resolve([])
      if (cmd === 'list_document_folders') return Promise.resolve([])
      if (cmd === 'list_views') return Promise.resolve([])
      return Promise.resolve(null)
    }) as typeof defaultMockInvoke)

    const { result } = renderHook(() => useFileIndex('/vault'))

    expect(result.current.isLoading).toBe(true)

    await act(async () => {
      entriesLoad.resolve(mockEntries)
      await entriesLoad.promise
    })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
  })

  it('loads folders while the initial note scan is still pending', async () => {
    const entriesLoad = createDeferred<FileEntry[]>()
    const folders: FolderNode[] = [{ name: 'Projects', path: 'Projects', children: [] }]
    backendInvokeFn.mockImplementation(((cmd: string) => {
      if (isDocumentRootLoadCommand(cmd)) return entriesLoad.promise
      if (cmd === 'get_modified_files') return Promise.resolve([])
      if (cmd === 'list_document_folders') return Promise.resolve(folders)
      if (cmd === 'list_views') return Promise.resolve([])
      return Promise.resolve(null)
    }) as typeof defaultMockInvoke)

    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitFor(() => {
      expect(result.current.folders).toEqual(folders)
    })
    expect(result.current.isLoading).toBe(true)

    await act(async () => {
      entriesLoad.resolve(mockEntries)
      await entriesLoad.promise
    })

    await waitFor(() => {
      expect(result.current.entries).toEqual(mockEntries)
      expect(result.current.isLoading).toBe(false)
    })
  })

  it('loads modified files on mount', async () => {
    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitForModifiedFiles(result)

    expect(result.current.modifiedFiles[0].status).toBe('modified')
  })

  it('does nothing until a real document root path exists', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useFileIndex(''))

    await waitFor(() => {
      expect(result.current.entries).toEqual([])
      expect(result.current.modifiedFiles).toEqual([])
      expect(result.current.modifiedFilesError).toBeNull()
    })

    expect(backendInvokeFn).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    warnSpy.mockRestore()
  })

  it('loads initial main-window document root entries from the cached listing in Tauri mode', async () => {
    await enableTauriMode()
    mockCachedStartupEntries('/vault/cached.md', '/vault/fresh.md', { isA: 'Type' })

    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Cached'])
    })
    const issuedCommands = backendInvokeFn.mock.calls.map(([command]) => command)
    expect(issuedCommands).toContain('list_document_files')
    expect(issuedCommands).not.toContain('refresh_document_index')
  })

  it('uses cached initial document root entries in Tauri note-window mode', async () => {
    await enableTauriMode()
    window.history.replaceState(
      {},
      '',
      "/?window=document&path=%2Fvault%2Fnote%2Fhello.md&documentRootPath=%2Fvault&title=Hello",
    )
    mockCachedStartupEntries('/vault/note/cached.md', '/vault/note/fresh.md')

    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Cached'])
    })
    const issuedCommands = backendInvokeFn.mock.calls.map(([command]) => command)
    expect(issuedCommands).toContain('list_document_files')
    expect(issuedCommands).not.toContain('refresh_document_index')
  })

  it('uses cached active mounted workspace entries on startup in Tauri mode', async () => {
    await enableTauriMode()
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const documentRoots = [laputa, brian]
    const laputaStartupResponses: Partial<Record<string, FileEntry[]>> = {
      refresh_document_index: [
        { ...mockEntries[0], path: '/laputa/note/fresh.md', filename: 'fresh.md', title: 'Fresh' },
      ],
      list_document_files: [
        { ...mockEntries[0], path: '/laputa/note/cached.md', filename: 'cached.md', title: 'Cached' },
      ],
    }

    backendInvokeFn.mockImplementation(((cmd: string, args?: Record<string, unknown>) => {
      const response = args?.path === '/laputa' ? Reflect.get(laputaStartupResponses, cmd) : undefined
      if (response) return Promise.resolve(response)
      if (EMPTY_ARRAY_COMMANDS.has(cmd)) return Promise.resolve([])
      return Promise.resolve(null)
    }) as typeof defaultMockInvoke)

    const { result } = renderHook(() => useFileIndex('/laputa', documentRoots, documentRoots))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Cached'])
    })

    const laputaLoadCommands = backendInvokeFn.mock.calls
      .filter(([, args]) => args?.path === '/laputa')
      .map(([command]) => command)
    expect(laputaLoadCommands).toContain('list_document_files')
    expect(laputaLoadCommands).not.toContain('refresh_document_index')
  })

  it('marks the document root unavailable when the initial load finds a missing active document root', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    backendInvokeFn.mockImplementation(((cmd: string) => {
      if (isDocumentRootLoadCommand(cmd)) return Promise.reject(new Error('No such file or directory'))
      if (cmd === 'check_document_root_exists') return Promise.resolve(false)
      if (cmd === 'get_modified_files') return Promise.resolve(mockModifiedFiles)
      if (cmd === 'list_document_folders') return Promise.reject(new Error('ink:i18n-error:{"key":"native.error.documentFolderUnavailable"}'))
      if (cmd === 'list_views') return Promise.reject(new Error('ink:i18n-error:{"key":"native.error.documentFolderUnavailable"}'))
      return Promise.resolve(null)
    }) as typeof defaultMockInvoke)

    const { result } = renderHook(() => useFileIndex('/vault'))

    await waitFor(() => {
      expect(result.current.unavailableDocumentRootPath).toBe('/vault')
    })
    expect(result.current.entries).toEqual([])
    expect(result.current.folders).toEqual([])
    expect(result.current.views).toEqual([])
    expect(result.current.modifiedFiles).toEqual([])

    warnSpy.mockRestore()
  })

  it('ignores stale refresh_document_index results after the document root path changes', async () => {
    await enableTauriMode()
    const firstLoad = createDeferred<FileEntry[]>()
    const secondLoad = createDeferred<FileEntry[]>()

    backendInvokeFn.mockImplementation(buildReloadDocumentRootPathMock({
      '/vault-a': firstLoad.promise,
      '/vault-b': secondLoad.promise,
    }))

    const { result, rerender } = renderHook(
      ({ path }) => useFileIndex(path),
      { initialProps: { path: '/vault-a' } },
    )

    rerender({ path: '/vault-b' })

    await act(async () => {
      firstLoad.resolve([
        { ...mockEntries[0], path: '/vault-a/stale.md', filename: 'stale.md', title: 'Stale', isA: 'Type' },
      ])
      await firstLoad.promise
    })

    expect(result.current.entries).toEqual([])

    await act(async () => {
      secondLoad.resolve([
        { ...mockEntries[0], path: '/vault-b/journal.md', filename: 'journal.md', title: 'Journal', isA: 'Type' },
        { ...mockEntries[0], path: '/vault-b/2026-03-11.md', filename: '2026-03-11.md', title: 'March 11', isA: 'Journal' },
      ])
      await secondLoad.promise
    })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Journal', 'March 11'])
    })
  })
})


describe('resolveNoteStatus', () => {
  const mf = (path: string, status: string): ModifiedFile => ({ path, relativePath: path.replace('/vault/', ''), status })
  const status = (
    path: string,
    newPaths: Set<string>,
    modifiedFiles: ModifiedFile[],
    pendingSavePaths?: Set<string>,
    unsavedPaths?: Set<string>,
  ) => resolveDocumentStatus({ path, newPaths, modifiedFiles, pendingSavePaths, unsavedPaths })

  it('returns new when path is in newPaths (not yet on disk)', () => {
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [])).toBe('new')
  })

  it('returns new for untracked files in git', () => {
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'untracked')])).toBe('new')
  })

  it('returns new for added files in git', () => {
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'added')])).toBe('new')
  })

  it('returns modified for git-modified files', () => {
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')])).toBe('modified')
  })

  it('returns clean for files not in git status', () => {
    expect(status('/vault/x.md', new Set(), [])).toBe('clean')
  })

  it('returns modified for deleted files so deleted previews keep diff affordances', () => {
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'deleted')])).toBe('modified')
  })

  it('returns clean for unsupported git statuses', () => {
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'renamed')])).toBe('clean')
  })

  it('newPaths takes priority over git modified', () => {
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [mf('/vault/x.md', 'modified')])).toBe('new')
  })

  it('pendingSave takes priority over new status', () => {
    const pendingSave = new Set(['/vault/x.md'])
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [], pendingSave)).toBe('pendingSave')
  })

  it('pendingSave takes priority over modified status', () => {
    const pendingSave = new Set(['/vault/x.md'])
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')], pendingSave)).toBe('pendingSave')
  })

  it('pendingSave takes priority over clean status', () => {
    const pendingSave = new Set(['/vault/x.md'])
    expect(status('/vault/x.md', new Set(), [], pendingSave)).toBe('pendingSave')
  })

  it('without pendingSavePaths parameter, behavior is unchanged', () => {
    // Omitting the optional parameter should produce the same results as before
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [])).toBe('new')
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')])).toBe('modified')
    expect(status('/vault/x.md', new Set(), [])).toBe('clean')
  })

  it('empty pendingSavePaths set does not affect other statuses', () => {
    const emptyPending = new Set<string>()
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [], emptyPending)).toBe('new')
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')], emptyPending)).toBe('modified')
    expect(status('/vault/x.md', new Set(), [], emptyPending)).toBe('clean')
  })

  it('unsaved takes priority over all other statuses', () => {
    const unsaved = new Set(['/vault/x.md'])
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [], undefined, unsaved)).toBe('unsaved')
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')], undefined, unsaved)).toBe('unsaved')
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [], new Set(['/vault/x.md']), unsaved)).toBe('unsaved')
  })

  it('without unsavedPaths parameter, behavior is unchanged', () => {
    expect(status('/vault/x.md', new Set(['/vault/x.md']), [])).toBe('new')
    expect(status('/vault/x.md', new Set(), [mf('/vault/x.md', 'modified')])).toBe('modified')
  })
})
