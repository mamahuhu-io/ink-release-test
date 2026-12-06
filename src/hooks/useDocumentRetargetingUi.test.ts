import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { FolderNode, MetadataQuerySelection, FileEntry } from '../types'
import { makeEntry } from '../test-utils/documentListTestUtils'
import { useDocumentRetargetingUi } from './useDocumentRetargetingUi'

const documentRootPath = '/Users/example/Ink'
const activeEntry = makeEntry({
  path: `${documentRootPath}/projects/alpha.md`,
  filename: 'alpha.md',
  title: 'Alpha',
})

function renderUi(overrides: {
  activeEntry?: FileEntry | null
  entries?: FileEntry[]
  folders?: FolderNode[]
  selection?: MetadataQuerySelection
  documentRootPath?: string
} = {}) {
  const {
    entries = [activeEntry], folders = [], selection = { kind: 'filter', filter: 'all' },
    documentRootPath: rootPath = documentRootPath,
  } = overrides
  const selectedEntry = overrides.activeEntry ?? activeEntry
  return renderHook(() => useDocumentRetargetingUi({
    activeEntry: selectedEntry,
    activeDocumentBlocked: false,
    entries,
    folders,
    selection,
    setSelection: vi.fn(),
    documentRootPath: rootPath,
    moveDocumentToFolder: vi.fn(),
  }))
}

describe('useNoteRetargetingUi', () => {
  it('offers the document root root as a folder move destination for nested notes', () => {
    const { result } = renderUi()

    expect(result.current.canMoveActiveDocumentToFolder).toBe(true)

    act(() => {
      result.current.openMoveDocumentToFolderDialog()
    })

    expect(result.current.folderOptions).toEqual([
      expect.objectContaining({
        current: false,
        id: '',
        label: 'Ink',
      }),
    ])
  })

  it('marks the current Windows-style folder with the same normalization used by drops', () => {
    const windowsDocumentRootPath = 'C:\\Users\\luca\\Ink'
    const windowsEntry = makeEntry({
      path: `${windowsDocumentRootPath}\\projects\\alpha.md`,
      filename: 'alpha.md',
      title: 'Alpha',
    })

    const { result } = renderUi({
      activeEntry: windowsEntry,
      entries: [windowsEntry],
      folders: [{ name: 'projects', path: 'projects', children: [] }],
      documentRootPath: windowsDocumentRootPath,
    })

    act(() => {
      result.current.openMoveDocumentToFolderDialog()
    })

    expect(result.current.canMoveActiveDocumentToFolder).toBe(true)
    expect(result.current.folderOptions).toEqual([
      expect.objectContaining({
        current: false,
        id: '',
        label: 'Ink',
      }),
      expect.objectContaining({
        current: true,
        id: 'projects',
        label: 'projects',
      }),
    ])
  })
})
