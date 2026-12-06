import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSelectedRootFolders, loadSelectedRootViews } from './fileIndexCommands'
import type { ViewDefinition } from '../types'
import type { DocumentRoot } from '../models/documentRoots'

const mockInvoke = vi.fn()

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (command: string, args?: Record<string, unknown>) => mockInvoke(command, args),
}))

function viewDefinition(name: string): ViewDefinition {
  return {
    name,
    icon: null,
    color: null,
    sort: null,
    filters: { all: [] },
  }
}

describe('loadSelectedRootViews', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
  })

  it('loads saved views from every explicitly supplied directory with source identity', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_views') return Promise.resolve([])

      if (args?.documentRootPath === '/personal') {
        return Promise.resolve([{ filename: 'focus.yml', definition: viewDefinition('Personal Focus') }])
      }
      if (args?.documentRootPath === '/team') {
        return Promise.resolve([{ filename: 'focus.yml', definition: viewDefinition('Team Focus') }])
      }
      return Promise.resolve([])
    })

    const views = await loadSelectedRootViews({
      documentRootPath: '/personal',
      documentRoots: [
        { label: 'Personal', path: '/personal', available: true },
        { label: 'Team', path: '/team', available: true },
      ],
    })

    expect(views.map((view) => ({
      filename: view.filename,
      name: view.definition.name,
      rootPath: view.rootPath,
      workspacePath: view.workspace?.path,
    }))).toEqual([
      { filename: 'focus.yml', name: 'Personal Focus', rootPath: '/personal', workspacePath: '/personal' },
      { filename: 'focus.yml', name: 'Team Focus', rootPath: '/team', workspacePath: '/team' },
    ])
  })

  it('loads saved views from the explicitly supplied directories', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_views') return Promise.resolve([])

      if (args?.documentRootPath === '/default') {
        return Promise.resolve([{ filename: 'default.yml', definition: viewDefinition('Default View') }])
      }
      if (args?.documentRootPath === '/mounted') {
        return Promise.resolve([{ filename: 'mounted.yml', definition: viewDefinition('Mounted View') }])
      }
      throw new Error(`Unexpected vaultPath ${String(args?.documentRootPath)}`)
    })

    const views = await loadSelectedRootViews({
      documentRootPath: '/default',
      documentRoots: [
        { label: 'Default', path: '/default', available: true },
        { label: 'Mounted', path: '/mounted', available: true },
      ],
    })

    expect(views.map((view) => view.definition.name)).toEqual(['Default View', 'Mounted View'])
  })

  it('loads saved views from the active workspace when folder document roots omit it', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_views') return Promise.resolve([])

      if (args?.documentRootPath === '/active') {
        return Promise.resolve([{ filename: 'active.yml', definition: viewDefinition('Active View') }])
      }
      if (args?.documentRootPath === '/mounted') {
        return Promise.resolve([{ filename: 'mounted.yml', definition: viewDefinition('Mounted View') }])
      }
      throw new Error(`Unexpected vaultPath ${String(args?.documentRootPath)}`)
    })

    const views = await loadSelectedRootViews({
      documentRootPath: '/active',
      documentRoots: [
        { label: 'Mounted', path: '/mounted', available: true },
      ],
    })

    expect(views.map((view) => [view.definition.name, view.rootPath])).toEqual([
      ['Mounted View', '/mounted'],
      ['Active View', '/active'],
    ])
  })

  it('ignores directory roots with null paths instead of crashing during native loading', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_views') return Promise.resolve([])
      if (args?.documentRootPath === '/active') {
        return Promise.resolve([{ filename: 'active.yml', definition: viewDefinition('Active View') }])
      }
      throw new Error(`Unexpected vaultPath ${String(args?.documentRootPath)}`)
    })

    const malformedDocumentRoot = {
      label: 'Unavailable',
      path: null,
      available: false,
    } as unknown as DocumentRoot

    const views = await loadSelectedRootViews({
      documentRootPath: '/active',
      documentRoots: [malformedDocumentRoot],
    })

    expect(views.map((view) => view.definition.name)).toEqual(['Active View'])
  })
})

describe('loadSelectedRootFolders', () => {
  beforeEach(() => {
    mockInvoke.mockReset()
  })

  it('loads folders from the active workspace when folder document roots omit it', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_document_folders') return Promise.resolve([])

      const path = String(args?.path)
      if (path === '/active') {
        return Promise.resolve([{ name: 'active-folder', path: 'active-folder', children: [] }])
      }
      if (path === '/mounted') {
        return Promise.resolve([{ name: 'mounted-folder', path: 'mounted-folder', children: [] }])
      }
      throw new Error(`Unexpected path ${path}`)
    })

    const folders = await loadSelectedRootFolders({
      documentRootPath: '/active',
      documentRoots: [
        { label: 'Mounted', path: '/mounted', available: true },
      ],
    })

    expect(folders).toEqual([
      {
        name: 'Mounted',
        path: '',
        rootPath: '/mounted',
        children: [{ name: 'mounted-folder', path: 'mounted-folder', rootPath: '/mounted', children: [] }],
      },
      {
        name: 'active',
        path: '',
        rootPath: '/active',
        children: [{ name: 'active-folder', path: 'active-folder', rootPath: '/active', children: [] }],
      },
    ])
  })

  it('does not duplicate the active workspace when folder document roots already include it', async () => {
    mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'list_document_folders') return Promise.resolve([])
      return Promise.resolve([{ name: `${String(args?.path)}-folder`, path: 'folder', children: [] }])
    })

    const folders = await loadSelectedRootFolders({
      documentRootPath: '/active',
      documentRoots: [
        { label: 'Active', path: '/active', available: true },
      ],
    })

    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(folders).toEqual([{ name: '/active-folder', path: 'folder', children: [] }])
  })
})

it('loads explicitly supplied directories independently of obsolete mount flags', async () => {
  mockInvoke.mockReset()
  mockInvoke.mockImplementation((command: string, args?: Record<string, unknown>) => command === 'list_views'
    ? Promise.resolve([{ filename: 'view.yml', definition: viewDefinition(String(args?.documentRootPath)) }])
    : Promise.resolve([]))
  const roots = [
    { label: 'Personal', path: '/personal', available: true },
    { label: 'Team', path: '/team', mounted: false, available: true },
  ]
  const views = await loadSelectedRootViews({ documentRootPath: '/personal', documentRoots: roots })
  expect(views.map(view => view.definition.name)).toEqual(['/personal', '/team'])
})
