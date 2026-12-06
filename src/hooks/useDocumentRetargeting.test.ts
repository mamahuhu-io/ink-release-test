import { renderHook, act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderNode, DocumentNavigationSelection, FileEntry } from '../types'
import { trackDocumentRetargeted } from '../lib/productAnalytics'
import { useDocumentRetargeting } from './useDocumentRetargeting'

vi.mock('../lib/productAnalytics', () => ({
  trackDocumentRetargeted: vi.fn(),
}))

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/vault/notes/alpha.md',
  filename: 'alpha.md',
  title: 'Alpha',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: 'Active',
  archived: false,
  modifiedAt: 1700000000,
  createdAt: 1700000000,
  fileSize: 10,
  snippet: '',
  wordCount: 0,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  outgoingLinks: [],
  template: null,
  sort: null,
  sidebarLabel: null,
  view: null,
  visible: null,
  properties: {},
  ...overrides,
})

const folders: FolderNode[] = [
  { name: 'notes', path: 'notes', children: [] },
  { name: 'projects', path: 'projects', children: [] },
]

describe('useNoteRetargeting', () => {
  const setSelection = vi.fn()
  const moveDocumentToFolder = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  function renderUseDocumentRetargeting(
    selection: DocumentNavigationSelection,
    entries: FileEntry[] = [
      makeEntry(),
      makeEntry({ path: '/vault/type/project.md', filename: 'project.md', title: 'Project', isA: 'Type' }),
    ],
    documentRootPath = '/vault',
  ) {
    return renderHook(() => useDocumentRetargeting({
      entries,
      folders,
      selection,
      setSelection,
      documentRootPath,
      moveDocumentToFolder,
    }))
  }

  it('moves a document without changing the selected folder', async () => {
    const selection: DocumentNavigationSelection = { kind: 'folder', path: 'notes' }
    moveDocumentToFolder.mockImplementation(async (
      path: string,
      _folderPath: string,
      _documentRootPath: string,
      onEntryRenamed: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }) => void,
    ) => {
      onEntryRenamed(path, { path: '/vault/projects/alpha.md', filename: 'alpha.md' })
      return { new_path: '/vault/projects/alpha.md' }
    })
    const { result } = renderUseDocumentRetargeting(selection)

    await act(async () => {
      await result.current.moveIntoFolder('/vault/notes/alpha.md', 'projects')
    })

    expect(moveDocumentToFolder).toHaveBeenCalledWith(
      '/vault/notes/alpha.md',
      'projects',
      '/vault',
      expect.any(Function),
    )
    expect(setSelection).not.toHaveBeenCalled()
    expect(trackDocumentRetargeted).toHaveBeenCalledWith({
      targetKind: 'folder',
      folderDestination: 'folder',
    })
  })

  it('moves a nested note back to the document root root', async () => {
    const nestedEntry = makeEntry({ path: '/vault/notes/alpha.md' })
    moveDocumentToFolder.mockResolvedValue({ new_path: '/vault/alpha.md' })
    const { result } = renderUseDocumentRetargeting(
      { kind: 'filter', filter: 'all' },
      [nestedEntry],
    )

    expect(result.current.canDropDocumentOnFolder('/vault/notes/alpha.md', '')).toBe(true)

    await act(async () => {
      await result.current.moveIntoFolder('/vault/notes/alpha.md', '')
    })

    expect(moveDocumentToFolder).toHaveBeenCalledWith(
      '/vault/notes/alpha.md',
      '',
      '/vault',
      expect.any(Function),
    )
    expect(trackDocumentRetargeted).toHaveBeenCalledWith({
      targetKind: 'folder',
      folderDestination: 'root',
    })
  })

  it('uses normalized paths when checking a Windows folder destination', async () => {
    const windowsEntry = makeEntry({
      path: 'C:\\vault\\projects\\alpha.md',
      filename: 'alpha.md',
    })
    moveDocumentToFolder.mockResolvedValue({ new_path: 'C:\\vault\\projects\\alpha.md' })
    const { result } = renderUseDocumentRetargeting(
      { kind: 'filter', filter: 'all' },
      [windowsEntry],
      'C:\\vault',
    )

    expect(result.current.canDropDocumentOnFolder('C:\\vault\\projects\\alpha.md', 'projects')).toBe(false)
    expect(result.current.canDropDocumentOnFolder('C:\\vault\\projects\\alpha.md', '\\archive\\')).toBe(true)

    await act(async () => {
      await result.current.moveIntoFolder('C:\\vault\\projects\\alpha.md', '\\archive\\')
    })

    expect(moveDocumentToFolder).toHaveBeenCalledWith(
      'C:\\vault\\projects\\alpha.md',
      'archive',
      'C:\\vault',
      expect.any(Function),
    )
  })
})
