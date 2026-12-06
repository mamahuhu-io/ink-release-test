import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry } from '../types'
import { useFileIndex } from './useFileIndex'

const backendInvokeFn = vi.fn()
let mockIsTauri = true
const ACTIVE_DOCUMENT_ROOT_PATH = '/laputa'
const EMPTY_ARRAY_COMMANDS = new Set(['get_modified_files', 'list_document_files_folders', 'list_views'])

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => backendInvokeFn(...args),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => mockIsTauri,
  mockInvoke: (command: string, args?: Record<string, unknown>) => backendInvokeFn(command, args),
}))

function makeEntry(): FileEntry {
  return {
    path: `${ACTIVE_DOCUMENT_ROOT_PATH}/note/recovered.md`,
    filename: 'recovered.md',
    title: 'Recovered',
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

function makeReconciledEntry(): FileEntry {
  return { ...makeEntry(), title: 'Reconciled' }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((next) => { resolve = next })
  return { promise, resolve }
}

function commandPath(args?: Record<string, unknown>): string {
  return typeof args?.path === 'string' ? args.path : ''
}

function buildUpgradeStartupMock() {
  let activeLists = 0
  let activeReloads = 0

  return {
    activeListCount: () => activeLists,
    activeReloadCount: () => activeReloads,
    invoke: (command: string, args?: Record<string, unknown>) => {
      if (command === 'list_document_files') {
        if (commandPath(args) !== ACTIVE_DOCUMENT_ROOT_PATH) return Promise.resolve([])
        activeLists += 1
        return Promise.resolve([])
      }
      if (command === 'refresh_document_index') {
        if (commandPath(args) !== ACTIVE_DOCUMENT_ROOT_PATH) return Promise.resolve([])
        activeReloads += 1
        return Promise.resolve(activeReloads === 1 ? [] : [makeEntry()])
      }
      if (EMPTY_ARRAY_COMMANDS.has(command)) return Promise.resolve([])
      return Promise.resolve(null)
    },
  }
}

describe('useFileIndex startup recovery', () => {
  beforeEach(() => {
    mockIsTauri = true
    backendInvokeFn.mockReset()
  })

  it('reloads the active workspace only after an empty cached startup scan', async () => {
    const ink: DocumentRoot = { label: 'Laputa', path: ACTIVE_DOCUMENT_ROOT_PATH, available: true }
    const startupMock = buildUpgradeStartupMock()
    backendInvokeFn.mockImplementation(startupMock.invoke)

    const { result, rerender } = renderHook(
      ({ documentRoots }: { documentRoots?: DocumentRoot[] }) => useFileIndex(ACTIVE_DOCUMENT_ROOT_PATH, documentRoots, documentRoots),
      { initialProps: { documentRoots: undefined } },
    )

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(result.current.entries).toEqual([])

    rerender({ documentRoots: [ink] })

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])
    })
    expect(startupMock.activeListCount()).toBeGreaterThanOrEqual(2)
    expect(startupMock.activeReloadCount()).toBeGreaterThanOrEqual(2)
  })

  it('retries an empty active workspace when persisted metadata is ready before startup', async () => {
    const ink: DocumentRoot = { label: 'Laputa', path: ACTIVE_DOCUMENT_ROOT_PATH, available: true }
    const documentRoots = [ink]
    const startupMock = buildUpgradeStartupMock()
    backendInvokeFn.mockImplementation(startupMock.invoke)

    const { result } = renderHook(() => (
      useFileIndex(ACTIVE_DOCUMENT_ROOT_PATH, documentRoots, documentRoots)
    ))

    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])
    })
    expect(startupMock.activeReloadCount()).toBeGreaterThanOrEqual(2)
  })

  it('makes the active document root usable from a snapshot before reconciliation finishes', async () => {
    const reconciliation = createDeferred<FileEntry[]>()
    backendInvokeFn.mockImplementation((command: string) => {
      if (command === 'read_document_index_snapshot') return Promise.resolve([makeEntry()])
      if (command === 'list_document_files') return reconciliation.promise
      if (EMPTY_ARRAY_COMMANDS.has(command)) return Promise.resolve([])
      return Promise.resolve(null)
    })

    const { result } = renderHook(() => useFileIndex(ACTIVE_DOCUMENT_ROOT_PATH))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.entries.map((entry) => entry.title)).toEqual(['Recovered'])

    reconciliation.resolve([makeReconciledEntry()])
    await waitFor(() => {
      expect(result.current.entries.map((entry) => entry.title)).toEqual(['Reconciled'])
    })
  })
})
