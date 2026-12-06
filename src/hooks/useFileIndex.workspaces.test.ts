import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { FileEntry } from '../types'
import { useFileIndex } from './useFileIndex'
import { workspaceIdentityFromDocumentRoot } from '../utils/workspaces'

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

type MockCommandHandler = (args?: Record<string, unknown>) => unknown

const defaultMockHandlers: Record<string, MockCommandHandler> = {
  list_document_files: () => mockEntries,
  refresh_document_index: () => mockEntries,
  get_modified_files: () => [],
  list_document_folders: () => [],
  list_views: () => [],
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

async function enableTauriMode() {
  mockIsTauri = true
  const tauri = await import('@tauri-apps/api/core')
  vi.mocked(tauri.invoke).mockImplementation((command: string, args?: Record<string, unknown>) =>
    backendInvokeFn(command, args),
  )
}

type EntryLoad = FileEntry[] | Promise<FileEntry[]>

function entryForPath(path: string): FileEntry {
  return {
    ...mockEntries[0],
    path: `${path}/note/hello.md`,
    title: path === '/team' ? 'Team Hello' : 'Personal Hello',
  }
}

function backendFolder(name: string) {
  return { name, path: 'projects', children: [] }
}

function mountedFolderRoot(label: string, rootPath: string, childName: string) {
  return {
    name: label,
    path: '',
    rootPath,
    children: [{ name: childName, path: 'projects', rootPath, children: [] }],
  }
}

function viewFile(filename: string, name: string) {
  return {
    filename,
    definition: { name, icon: null, color: null, sort: null, filters: { all: [] } },
  }
}

type CommandArguments = Record<string, unknown> | undefined

function commandPath(args: CommandArguments, key: string): string {
  const value = args ? Reflect.get(args, key) : undefined
  return typeof value === 'string' ? value : ''
}

interface WorkspaceBackendOptions {
  entriesByPath?: Record<string, EntryLoad>
  foldersByPath?: Record<string, ReturnType<typeof backendFolder>[]>
  viewsByDocumentRootPath?: Record<string, ReturnType<typeof viewFile>[]>
}

function mockWorkspaceBackend(options: WorkspaceBackendOptions = {}) {
  const entries = new Map(Object.entries(options.entriesByPath ?? {}))
  const folders = new Map(Object.entries(options.foldersByPath ?? {}))
  const views = new Map(Object.entries(options.viewsByDocumentRootPath ?? {}))
  const loadEntries: MockCommandHandler = args => {
    const path = commandPath(args, 'path')
    return entries.get(path) ?? [entryForPath(path)]
  }
  const handlers = new Map<string, MockCommandHandler>([
    ['list_document_files', loadEntries],
    ['refresh_document_index', loadEntries],
    ['list_document_folders', args => folders.get(commandPath(args, 'path')) ?? []],
    ['list_views', args => views.get(commandPath(args, 'documentRootPath')) ?? []],
    ['get_modified_files', () => []],
  ])
  backendInvokeFn.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
    const handler = handlers.get(cmd)
    return Promise.resolve(handler ? handler(args) : null)
  })
}

describe('useFileIndex workspaces', () => {
  beforeEach(() => {
    mockIsTauri = false
    backendInvokeFn.mockReset()
    backendInvokeFn.mockImplementation(defaultMockInvoke)
  })

  it('loads entries from every mounted workspace and annotates provenance', async () => {
    mockWorkspaceBackend()

    const documentRoots = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    const { result } = renderHook(() => useFileIndex('/personal', documentRoots))

    await waitForEntries(result, 2)

    expect(result.current.entries.map((entry) => entry.workspace?.alias).sort()).toEqual(['personal', 'team'])
    expect(result.current.entries.find((entry) => entry.workspace?.alias === 'team')?.workspace).not.toHaveProperty('defaultForNewNotes')
  })

  it('loads one folder root per mounted workspace when folder document roots are provided', async () => {
    const documentRoots = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    mockWorkspaceBackend({
      foldersByPath: {
        '/personal': [backendFolder('personal-projects')],
        '/team': [backendFolder('team-projects')],
      },
    })

    const { result } = renderHook(() => useFileIndex('/personal', documentRoots, documentRoots))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.folders).toEqual([
        mountedFolderRoot('Personal', '/personal', 'personal-projects'),
        mountedFolderRoot('Team', '/team', 'team-projects'),
      ])
    })
  })

  it('keeps the active document root folder root visible when it is absent from mounted folder document roots', async () => {
    const entryDocumentRoots = [
      { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: false },
      { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true },
    ]
    const folderDocumentRoots = [entryDocumentRoots[1]]
    mockWorkspaceBackend({
      foldersByPath: {
        '/brian': [backendFolder('brian-projects')],
        '/laputa': [backendFolder('laputa-projects')],
      },
    })

    const { result } = renderHook(() => useFileIndex('/brian', entryDocumentRoots, folderDocumentRoots))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.folders).toEqual([
        mountedFolderRoot('Laputa', '/laputa', 'laputa-projects'),
        mountedFolderRoot('brian', '/brian', 'brian-projects'),
      ])
    })
  })

  it('updates document provenance labels without reloading indexed contents', async () => {
    mockWorkspaceBackend()
    const documentRoots = [
      { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
      { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true },
    ]
    const { result, rerender } = renderHook(
      ({ teamLabel }) => useFileIndex('/personal', documentRoots.map((root) => root.path === '/team' ? { ...root, label: teamLabel } : root), documentRoots),
      { initialProps: { teamLabel: 'Team' } },
    )

    await waitForEntries(result, 2)
    const documentRootLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => isDocumentRootLoadCommand(command)).length
    const folderLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => command === 'list_document_folders').length

    rerender({ teamLabel: 'Shared' })

    await waitFor(() => {
      expect(result.current.entries.find((entry) => entry.workspace?.path === '/team')?.workspace?.label).toBe('Shared')
    })
    expect(backendInvokeFn.mock.calls.filter(([command]) => isDocumentRootLoadCommand(command))).toHaveLength(documentRootLoadCalls)
    expect(backendInvokeFn.mock.calls.filter(([command]) => command === 'list_document_folders')).toHaveLength(folderLoadCalls)
  })

  it('loads a newly added workspace incrementally without clearing existing entries', async () => {
    mockWorkspaceBackend()
    const personal = { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const { result, rerender } = renderHook(
      ({ documentRoots }) => useFileIndex('/personal', documentRoots, documentRoots),
      { initialProps: { documentRoots: [personal] } },
    )

    await waitForEntries(result, 1)
    expect(result.current.entries.map((entry) => entry.workspace?.path)).toEqual(['/personal'])

    rerender({ documentRoots: [personal, team] })

    expect(result.current.entries.map((entry) => entry.workspace?.path)).toContain('/personal')
    await waitForEntries(result, 2)
    expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/personal', '/team'])
  })

  it('keeps preloaded workspace entries mounted when switching the visible document root', async () => {
    mockWorkspaceBackend()
    const personal = { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const documentRoots = [personal, team]
    const { result, rerender } = renderHook(
      ({ path }) => useFileIndex(path, documentRoots),
      { initialProps: { path: '/personal' } },
    )

    await waitForEntries(result, 2)
    const documentRootLoadCalls = backendInvokeFn.mock.calls.filter(([command]) => isDocumentRootLoadCommand(command)).length

    rerender({ path: '/team' })

    expect(result.current.isLoading).toBe(false)
    expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/personal', '/team'])
    await waitFor(() => {
      expect(backendInvokeFn.mock.calls.filter(([command]) => isDocumentRootLoadCommand(command))).toHaveLength(documentRootLoadCalls)
    })
  })

  it('reloads scoped folder roots when another mounted workspace is added', async () => {
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const third = { label: 'Third', path: '/third', alias: 'third', available: true, mounted: true }
    mockWorkspaceBackend({
      foldersByPath: {
        '/brian': [backendFolder('brian-root')],
        '/laputa': [backendFolder('laputa-root')],
        '/third': [backendFolder('third-root')],
      },
    })
    const { result, rerender } = renderHook(
      ({ folderDocumentRoots }) => useFileIndex('/brian', [brian, laputa, third], folderDocumentRoots),
      { initialProps: { folderDocumentRoots: [brian] } },
    )

    await waitForEntries(result, 3)
    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.name)).toEqual(['brian-root'])
    })

    rerender({ folderDocumentRoots: [brian, laputa] })

    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.rootPath)).toEqual(['/brian', '/laputa'])
    })

    rerender({ folderDocumentRoots: [brian, laputa, third] })

    await waitFor(() => {
      expect(result.current.folders.map((folder) => folder.rootPath)).toEqual(['/brian', '/laputa', '/third'])
    })
  })

  it('loads secondary workspaces progressively without an I/O stampede', async () => {
    const laputaLoad = createDeferred<FileEntry[]>()
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const team = { label: 'Team', path: '/team', alias: 'team', available: true, mounted: true }
    const documentRoots = [brian, laputa, team]

    mockWorkspaceBackend({
      entriesByPath: { '/laputa': laputaLoad.promise },
    })

    const { result } = renderHook(() => useFileIndex('/brian', documentRoots, documentRoots))

    await waitFor(() => expect(result.current.entries.map((entry) => entry.workspace?.path)).toEqual(['/brian']))
    expect(backendInvokeFn.mock.calls.some(([command, args]) => (
      isDocumentRootLoadCommand(command) && args?.path === '/team'
    ))).toBe(false)

    await act(async () => {
      laputaLoad.resolve([{ ...mockEntries[0], path: '/laputa/note/hello.md' }])
    })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/brian', '/laputa', '/team'])
    })
  })

  it('derives a nested workspace from its loaded ancestor instead of scanning twice', async () => {
    const parent = { label: 'Parent', path: '/vault', alias: 'parent', available: true, mounted: true }
    const nested = { label: 'Nested', path: '/vault/nested', alias: 'nested', available: true, mounted: true }
    mockWorkspaceBackend({
      entriesByPath: {
        '/vault': [
          { ...entryForPath('/vault'), path: '/vault/root.md' },
          { ...entryForPath('/vault'), path: '/vault/nested/inside.md' },
        ],
      },
    })

    const { result } = renderHook(() => useFileIndex('/vault', [parent, nested]))

    await waitForEntries(result, 2)
    await waitFor(() => {
      expect(result.current.entries.find((entry) => entry.path.endsWith('inside.md'))?.workspace?.path)
        .toBe('/vault/nested')
    })
    expect(backendInvokeFn.mock.calls.filter(([command, args]) => (
      isDocumentRootLoadCommand(command) && args?.path === '/vault/nested'
    ))).toHaveLength(0)
  })

  it('preserves mounted workspace entries that arrive while the active document root scan is pending', async () => {
    const field = { label: 'Field Notes', path: '/field', alias: 'field', available: true, mounted: true }
    const research = { label: 'Research Lab', path: '/research', alias: 'research', available: true, mounted: true }
    const documentRoots = [field, research]
    const fieldLoad = createDeferred<FileEntry[]>()
    mockWorkspaceBackend({
      entriesByPath: { '/field': fieldLoad.promise },
    })

    const { result } = renderHook(() => useFileIndex('/field', documentRoots, documentRoots))

    act(() => {
      result.current.addEntry({
        ...mockEntries[0],
        path: '/research/note/hello.md',
        title: 'Research Hello',
        workspace: workspaceIdentityFromDocumentRoot(research),
      })
    })

    act(() => {
      fieldLoad.resolve([{ ...mockEntries[0], path: '/field/note/hello.md', title: 'Field Hello' }])
    })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.workspace?.path).sort()).toEqual(['/field', '/research'])
    })
  })

  it('uses cached document root listing for background workspace loads in Tauri mode', async () => {
    await enableTauriMode()
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const documentRoots = [brian, laputa]
    mockWorkspaceBackend()

    const { result } = renderHook(() => useFileIndex('/brian', documentRoots, documentRoots))

    await waitForEntries(result, 2)

    const laputaLoadCommands = backendInvokeFn.mock.calls
      .filter(([, args]) => args?.path === '/laputa')
      .map(([command]) => command)
    expect(laputaLoadCommands).toContain('list_document_files')
    expect(laputaLoadCommands).not.toContain('refresh_document_index')
  })

  it('clears stale views immediately when switching to another preloaded workspace', async () => {
    mockWorkspaceBackend({
      viewsByDocumentRootPath: {
        '/brian': [viewFile('brian.yml', 'Brian View')],
      },
    })
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const documentRoots = [brian, laputa]
    const { result, rerender } = renderHook(
      ({ path }) => useFileIndex(path, documentRoots),
      { initialProps: { path: '/brian' } },
    )

    await waitFor(() => {
      expect(result.current.views.map((view) => view.filename)).toEqual(['brian.yml'])
    })

    rerender({ path: '/laputa' })

    expect(result.current.views).toEqual([])
    await waitFor(() => {
      expect(result.current.views).toEqual([])
    })
  })
})
