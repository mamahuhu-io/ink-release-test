import { loadLocale } from '../lib/i18n'
import { useEffect, useRef, useState } from 'react'
import { renderHook, act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MetadataQuerySelection, FileEntry } from '../types'
import { useFolderActions } from './useFolderActions'

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(),
}))

const { mockInvoke } = await import('../mock-tauri/index')
const mockInvokeFn = mockInvoke as ReturnType<typeof vi.fn>

const folderEntry: FileEntry = {
  path: '/vault/projects/note.md',
  filename: 'note.md',
  title: 'Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: null,
  createdAt: null,
  fileSize: 10,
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
}

function renderFolderActions({
  initialSelection,
  preserveOtherTabs = false,
  initialTabs = [{ entry: folderEntry, content: '# Note' }],
  reloadDocumentRoot,
  reloadFolders,
  setToastMessage,
}: {
  initialSelection: MetadataQuerySelection
  preserveOtherTabs?: boolean
  initialTabs?: Array<{ entry: FileEntry; content: string }>
  reloadDocumentRoot: ReturnType<typeof vi.fn>
  reloadFolders: ReturnType<typeof vi.fn>
  setToastMessage: ReturnType<typeof vi.fn>
}) {
  return renderHook(() => {
    const [selection, setSelection] = useState<MetadataQuerySelection>(initialSelection)
    const [tabs, setTabs] = useState(initialTabs)
    const [activeTabPath, setActiveTabPath] = useState<string | null>(initialTabs[0]?.entry.path ?? null)
    const activeTabPathRef = useRef(activeTabPath)

    useEffect(() => {
      activeTabPathRef.current = activeTabPath
    }, [activeTabPath])

    const actions = useFolderActions({
      onFolderDeleted: preserveOtherTabs ? folderPath => {
        const next = tabs.filter(tab => !tab.entry.path.startsWith(`/vault/${folderPath}/`))
        setTabs(next)
        setActiveTabPath(next[0]?.entry.path ?? null)
      } : undefined,

      documentRootPath: '/vault',
      selection,
      setSelection,
      setTabs,
      activeTabPathRef,
      handleSwitchTab: setActiveTabPath,
      closeAllTabs: () => {
        setTabs([])
        setActiveTabPath(null)
      },
      reloadDocumentRoot,
      reloadFolders,
      setToastMessage,
    })

    return { actions, selection, tabs, activeTabPath }
  })
}

describe('useFolderActions', () => {
  let reloadDocumentRoot: ReturnType<typeof vi.fn>
  let reloadFolders: ReturnType<typeof vi.fn>
  let setToastMessage: ReturnType<typeof vi.fn>

  beforeEach(() => {
    mockInvokeFn.mockReset()
    reloadDocumentRoot = vi.fn()
    reloadFolders = vi.fn().mockResolvedValue([])
    setToastMessage = vi.fn()
  })

  it('renames a selected folder and updates selection plus active tab path', async () => {
    const renamedEntry = { ...folderEntry, path: '/vault/work/note.md' }
    reloadDocumentRoot.mockResolvedValue([renamedEntry])
    mockInvokeFn.mockResolvedValue({ old_path: 'projects', new_path: 'work' })

    const { result } = renderFolderActions({
      initialSelection: { kind: 'folder', path: 'projects' },
      reloadDocumentRoot,
      reloadFolders,
      setToastMessage,
    })

    await act(async () => {
      await result.current.actions.renameFolder('projects', 'work')
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('rename_folder', {
      documentRootPath: '/vault', folderPath: 'projects', newName: 'work',
    })
    expect(result.current.selection).toEqual({ kind: 'folder', path: 'work' })
    expect(result.current.tabs[0]?.entry.path).toBe('/vault/work/note.md')
    expect(result.current.activeTabPath).toBe('/vault/work/note.md')
    expect(setToastMessage).toHaveBeenCalledWith('Renamed folder to "work"')
  })

  it('deletes a selected folder and clears the active note gracefully', async () => {
    reloadDocumentRoot.mockResolvedValue([])
    mockInvokeFn.mockResolvedValue('projects')

    const { result } = renderFolderActions({
      initialSelection: { kind: 'folder', path: 'projects' },
      reloadDocumentRoot,
      reloadFolders,
      setToastMessage,
    })

    act(() => {
      result.current.actions.requestDeleteFolder('projects')
    })

    await act(async () => {
      await result.current.actions.confirmDeleteSelectedFolder()
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('delete_folder', {
      documentRootPath: '/vault', folderPath: 'projects',
    })
    expect(result.current.selection).toEqual({ kind: 'filter', filter: 'all' })
    expect(result.current.tabs).toEqual([])
    expect(result.current.activeTabPath).toBeNull()
    expect(setToastMessage).toHaveBeenCalledWith('Deleted folder "projects"')
  })
  it('keeps documents outside a deleted folder when document tab removal is supplied', async () => {
    const other = { ...folderEntry, path: '/vault/other.md', filename: 'other.md' }
    reloadDocumentRoot.mockResolvedValue([other])
    mockInvokeFn.mockResolvedValue('projects')
    const { result } = renderFolderActions({ initialSelection: { kind: 'folder', path: 'projects' },
      preserveOtherTabs: true, initialTabs: [{ entry: folderEntry, content: '# Deleted' }, { entry: other, content: '# Keep' }],
      reloadDocumentRoot, reloadFolders, setToastMessage })
    act(() => result.current.actions.requestDeleteFolder('projects'))
    await act(async () => { await result.current.actions.confirmDeleteSelectedFolder() })
    expect(result.current.tabs.map(tab => tab.content)).toEqual(['# Keep'])
    expect(result.current.activeTabPath).toBe('/vault/other.md')
  })

})


it('localizes the folder warning and cancellation keeps every file untouched', async () => {
  vi.clearAllMocks()
  await loadLocale('zh-CN')
  const input = {
    documentRootPath: '/docs', selection: { kind: 'folder' as const, path: 'drafts' },
    setSelection: vi.fn(), setTabs: vi.fn(), activeTabPathRef: { current: null },
    handleSwitchTab: vi.fn(), closeAllTabs: vi.fn(), reloadDocumentRoot: vi.fn(),
    reloadFolders: vi.fn(), setToastMessage: vi.fn(), locale: 'zh-CN' as const,
  }
  const { result } = renderHook(() => useFolderActions(input))
  act(() => result.current.requestDeleteFolder('drafts'))
  expect(result.current.confirmDeleteFolder).toMatchObject({
    path: 'drafts', title: '删除“drafts”及其所有内容？', confirmLabel: '删除文件夹',
    message: '这会永久删除此文件夹、所有子文件夹及其中的全部文件。此操作无法撤销。',
  })
  expect(mockInvokeFn).not.toHaveBeenCalled()
  act(() => result.current.cancelDeleteFolder())
  expect(result.current.confirmDeleteFolder).toBeNull()
  expect(mockInvokeFn).not.toHaveBeenCalled()
})
