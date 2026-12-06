import { invoke } from '@tauri-apps/api/core'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { syncDocumentRootAssetScope, useDocumentWindowLifecycle } from './useDocumentWindowLifecycle'

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ setTitle: vi.fn() }) }))

vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn(),
}))

const missingFileError = 'File does not exist'

function makeEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: '/vault/project/missing.md',
    filename: 'missing.md',
    title: 'Missing Note',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 1_700_000_000,
    createdAt: null,
    fileSize: 256,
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
    visible: true,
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

describe('useNoteWindowLifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  it('syncs the native resource scope using the document root argument', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    await syncDocumentRootAssetScope('/documents')
    expect(invoke).toHaveBeenCalledWith('sync_document_root_asset_scope_for_window', {
      documentRootPath: '/documents',
    })
  })

  it.each(['', '   '])('does not authorize a blank document root: %s', async (path) => {
    vi.mocked(isTauri).mockReturnValue(true)
    await syncDocumentRootAssetScope(path)
    expect(invoke).not.toHaveBeenCalled()
  })

  it('does not invoke native resource authorization in the browser', async () => {
    await syncDocumentRootAssetScope('/documents')
    expect(invoke).not.toHaveBeenCalled()
  })

  it('contains rejected fallback selection when note-window content disappears', async () => {
    const entry = makeEntry()
    vi.mocked(mockInvoke).mockImplementation(async (command: string) => {
      if (command === 'read_file_entry') return entry
      if (command === 'read_document_source') throw missingFileError
      return null
    })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const unhandledRejection = vi.fn()
    const handleSelectDocument = vi.fn(async () => {
      throw missingFileError
    })

    process.on('unhandledRejection', unhandledRejection)
    try {
      renderHook(() => useDocumentWindowLifecycle({
        activeTabPath: null,
        handleSelectDocument,
        documentWindowParams: {
          filePath: entry.path,
          documentRootPath: '/vault',
          documentTitle: entry.title,
        },
        openTabWithContent: vi.fn(),
        setToastMessage: vi.fn(),
        tabs: [],
      }))

      await waitFor(() => {
        expect(handleSelectDocument).toHaveBeenCalledWith(entry)
      })
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(unhandledRejection).not.toHaveBeenCalled()
      expect(warnSpy).toHaveBeenCalledWith(
        'Failed to select document after document-window content fallback:',
        missingFileError,
      )
    } finally {
      process.removeListener('unhandledRejection', unhandledRejection)
      warnSpy.mockRestore()
    }
  })
})

it('authorizes a separate window file before loading it and grants only its render resources', async () => {
  vi.mocked(isTauri).mockReturnValue(true)
  const entry = makeEntry({ path: '/outside/document.md' })
  vi.mocked(invoke).mockImplementation(async command => {
    if (command === 'read_file_entry') return entry
    if (command === 'read_document_source') return '# Separate window'
    return entry.path
  })
  const openTabWithContent = vi.fn()
  renderHook(() => useDocumentWindowLifecycle({
    activeTabPath: null, tabs: [], handleSelectDocument: vi.fn(), openTabWithContent,
    setToastMessage: vi.fn(), documentWindowParams: {
      filePath: entry.path, documentRootPath: '/outside', documentTitle: entry.title,
    },
  }))
  await waitFor(() => expect(openTabWithContent).toHaveBeenCalledWith(entry, '# Separate window'))
  const commands = vi.mocked(invoke).mock.calls.map(call => call[0])
  expect(commands.indexOf('authorize_document_file')).toBeLessThan(commands.indexOf('read_file_entry'))
  expect(invoke).toHaveBeenCalledWith('sync_document_asset_scope', { path: entry.path })
  expect(commands).not.toContain('sync_document_root_asset_scope_for_window')
})
