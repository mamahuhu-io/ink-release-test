import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileEntry } from '../types'
import { useFileIndex } from './useFileIndex'

const backendInvokeFn = vi.fn()
let mockIsTauri = true

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => backendInvokeFn(...args),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (command: string, args?: Record<string, unknown>) => backendInvokeFn(command, args),
}))

function makeEntry(path: string, title: string): FileEntry {
  return {
    path,
    filename: path.split('/').pop() ?? 'note.md',
    title,
    isA: 'Note',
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
  }
}

function commandKey(command: string, args?: Record<string, unknown>): string {
  return `${command}:${typeof args?.path === 'string' ? args.path : ''}`
}

describe('useFileIndex empty cache recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsTauri = true
  })

  it('keeps mounted workspace entries visible while a newly active empty workspace loads', async () => {
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const refactoring = { label: 'Refactoring', path: '/refactoring', alias: 'refactoring', available: true, mounted: true }
    const commandResults = new Map<string, unknown>([
      ['refresh_document_index:/laputa', [makeEntry('/laputa/note/hello.md', 'Laputa Hello')]],
      ['refresh_document_index:/refactoring', []],
      ['list_document_files:/refactoring', []],
      ['get_modified_files:', []],
      ['list_document_folders:', []],
      ['list_views:', []],
    ])

    backendInvokeFn.mockImplementation((command: string, args?: Record<string, unknown>) => {
      return Promise.resolve(commandResults.get(commandKey(command, args)) ?? null)
    })

    const { result, rerender } = renderHook(
      ({ activePath, documentRoots }) => useFileIndex(activePath, documentRoots, documentRoots),
      { initialProps: { activePath: '/laputa', documentRoots: [laputa] } },
    )

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Laputa Hello'])
    })

    rerender({ activePath: '/refactoring', documentRoots: [laputa, refactoring] })

    expect(result.current.entries.map((entry) => entry.title)).toContain('Laputa Hello')
    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toContain('Laputa Hello')
    })
  })

  it('reloads a background workspace when its cached startup listing is empty in Tauri mode', async () => {
    const brian = { label: 'Brian', path: '/brian', alias: 'brian', available: true, mounted: true }
    const laputa = { label: 'Laputa', path: '/laputa', alias: 'laputa', available: true, mounted: true }
    const commandResults = new Map<string, unknown>([
      ['refresh_document_index:/brian', [makeEntry('/brian/note/hello.md', 'Brian Hello')]],
      ['list_document_files:/laputa', []],
      ['refresh_document_index:/laputa', [makeEntry('/laputa/note/hello.md', 'Laputa Hello')]],
      ['get_modified_files:', []],
      ['list_document_folders:', []],
      ['list_views:', []],
    ])

    backendInvokeFn.mockImplementation((command: string, args?: Record<string, unknown>) => {
      return Promise.resolve(commandResults.get(commandKey(command, args)) ?? null)
    })

    const documentRoots = [brian, laputa]
    const { result } = renderHook(() => useFileIndex('/brian', documentRoots, documentRoots))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title).sort()).toEqual(['Brian Hello', 'Laputa Hello'])
    })

    const laputaLoads = backendInvokeFn.mock.calls
      .filter(([command, args]) => {
        return args?.path === '/laputa' && (command === 'list_document_files' || command === 'refresh_document_index')
      })
      .map(([command]) => command)
    expect(laputaLoads).toEqual(['list_document_files', 'refresh_document_index'])
  })
})
