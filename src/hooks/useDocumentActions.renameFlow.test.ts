import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'

import { useDocumentActions } from './useDocumentActions'
import type { DocumentActionsConfig } from './useDocumentActions'

import { clearDocumentContentCache } from './documentContentCache'


vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))
vi.mock('./mockFrontmatterHelpers', () => ({
  updateMockFrontmatter: vi.fn().mockReturnValue('---\nupdated: true\n---\n'),
  deleteMockFrontmatterProperty: vi.fn().mockReturnValue('---\n---\n'),
}))

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/Users/example/Ink/test.md',
  filename: 'test.md',
  title: 'Test Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: 'Active',
  archived: false,
  modifiedAt: 1700000000,
  createdAt: 1700000000,
  fileSize: 100,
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
  organized: false,
  favorite: false,
  favoriteIndex: null,
  listPropertiesDisplay: [],
  hasH1: false,
  ...overrides,
})

const makeWorkspace = (
  path: string,
  alias: string,
): NonNullable<FileEntry['workspace']> => ({
  id: alias,
  label: alias,
  alias,
  path,
  shortLabel: alias.slice(0, 2).toUpperCase(),
  color: null,
  icon: null,
  available: true,
})

describe('useNoteActions hook', () => {
  const addEntry = vi.fn()
  const removeEntry = vi.fn()
  const updateEntry = vi.fn()
  const setToastMessage = vi.fn()

  const makeConfig = (entries: FileEntry[] = []): DocumentActionsConfig => ({
    addEntry, removeEntry, entries, setToastMessage, updateEntry, documentRootPath: '/test/vault',
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(invoke).mockReset()
    vi.mocked(isTauri).mockReturnValue(false)
    clearDocumentContentCache()
    vi.useRealTimers()
  })

  function savedDocumentContentPaths() {
    return vi.mocked(mockInvoke).mock.calls.flatMap(([cmd, args]) => {
      if (cmd !== 'save_document_source') return []
      if (hasStringPath(args)) return [args.path]
      return []
    })
  }

  function hasStringPath(value: unknown): value is { path: string } {
    if (typeof value !== 'object') return false
    if (value === null) return false
    if (!('path' in value)) return false
    return typeof value.path === 'string'
  }

  describe('rename note updates wikilinks', () => {
    it('handleRenameNote passes entry title as old_title to rename_note', async () => {
      const entry = makeEntry({
        path: '/test/vault/weekly-review.md',
        filename: 'weekly-review.md',
        title: 'Weekly Review',
      })
      const replaceEntry = vi.fn()
      const config = makeConfig([entry])
      config.replaceEntry = replaceEntry
      config.locale = 'zh-CN'

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "rename_document") return { new_path: '/test/vault/sprint-retro.md', updated_files: 2 }
        if (cmd === 'read_document_source') return '---\nIs A: Note\n---\n# Sprint Retro\n'
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => {
        await result.current.handleRenameDocument(
          '/test/vault/weekly-review.md',
          'Sprint Retro',
          '/test/vault',
          replaceEntry,
        )
      })

      expect(mockInvoke).toHaveBeenCalledWith("rename_document", expect.objectContaining({
        document_root_path: '/test/vault',
        old_path: '/test/vault/weekly-review.md',
        new_title: 'Sprint Retro',
        old_title: 'Weekly Review',
      }))
      expect(setToastMessage).toHaveBeenCalledWith('已更新链接的文件数：2。')
    })

    it('handleRenameNote passes null old_title when entry not found', async () => {
      const config = makeConfig([])

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "rename_document") return { new_path: '/test/vault/new.md', updated_files: 0 }
        if (cmd === 'read_document_source') return '# New\n'
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => {
        await result.current.handleRenameDocument(
          '/test/vault/old.md', 'New', '/test/vault', vi.fn(),
        )
      })

      expect(mockInvoke).toHaveBeenCalledWith("rename_document", expect.objectContaining({
        old_title: null,
      }))
    })

    it('exposes the workspace move handler from composed note actions', async () => {
      const sourceWorkspace = makeWorkspace('/test/vault', 'personal')
      const destinationWorkspace = makeWorkspace('/team/vault', 'team')
      const entry = makeEntry({
        path: '/test/vault/project.md',
        filename: 'project.md',
        title: 'Project',
        workspace: sourceWorkspace,
      })
      const replaceEntry = vi.fn()
      const config = makeConfig([entry])

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "move_document_to_root") {
          return { new_path: '/team/vault/project.md', updated_files: 0, failed_updates: 0 }
        }
        if (cmd === 'read_document_source') return '# Project\n'
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => {
        await result.current.handleMoveDocumentToRoot(
          '/test/vault/project.md',
          destinationWorkspace,
          '/test/vault',
          replaceEntry,
        )
      })

      expect(mockInvoke).toHaveBeenCalledWith("move_document_to_root", expect.objectContaining({
        source_document_root_path: '/test/vault',
        destination_document_root_path: '/team/vault',
        old_path: '/test/vault/project.md',
      }))
      expect(replaceEntry).toHaveBeenCalledWith(
        '/test/vault/project.md',
        expect.objectContaining({ path: '/team/vault/project.md', workspace: destinationWorkspace }),
        '# Project\n',
      )
    })

    it('routes stale frontmatter saves to a note moved between workspaces', async () => {
      const sourcePath = '/test/vault/project.md'
      const destinationPath = '/team/vault/project.md'
      const sourceWorkspace = makeWorkspace('/test/vault', 'personal')
      const destinationWorkspace = makeWorkspace('/team/vault', 'team')
      const entry = makeEntry({
        path: sourcePath,
        filename: 'project.md',
        title: 'Project',
        workspace: sourceWorkspace,
      })
      const replaceEntry = vi.fn()
      const onPathRenamed = vi.fn()
      const config = makeConfig([entry])
      config.onPathRenamed = onPathRenamed

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "move_document_to_root") {
          return { new_path: destinationPath, updated_files: 0, failed_updates: 0 }
        }
        if (cmd === 'read_document_source') return '# Project\n'
        if (cmd === 'save_document_source') return undefined
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => {
        await result.current.handleMoveDocumentToRoot(
          sourcePath,
          destinationWorkspace,
          sourceWorkspace.path,
          replaceEntry,
        )
        await result.current.handleUpdateFrontmatter(sourcePath, 'status', 'Done')
      })

      const savePaths = savedDocumentContentPaths()

      expect(onPathRenamed).toHaveBeenCalledWith(sourcePath, destinationPath)
      expect(savePaths).toContain(destinationPath)
      expect(savePaths).not.toContain(sourcePath)
      expect(updateEntry).toHaveBeenCalledWith(destinationPath, expect.objectContaining({ status: 'Done' }))
    })

    it('handleUpdateFrontmatter triggers rename when title key is changed', async () => {
      const entry = makeEntry({
        path: '/test/vault/old-name.md',
        filename: 'old-name.md',
        title: 'Old Name',
      })
      const onPathRenamed = vi.fn()
      const replaceEntry = vi.fn()
      const config = makeConfig([entry])
      config.onPathRenamed = onPathRenamed
      config.replaceEntry = replaceEntry

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "rename_document") return { new_path: '/test/vault/new-name.md', updated_files: 1 }
        if (cmd === 'read_document_source') return '---\ntitle: New Name\n---\n# New Name\n'
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      // Open a tab for the entry so the rename can find it via tabsRef
      await act(async () => { result.current.handleSelectDocument(entry) })

      await act(async () => {
        await result.current.handleUpdateFrontmatter('/test/vault/old-name.md', 'title', 'New Name')
      })

      expect(mockInvoke).toHaveBeenCalledWith("rename_document", expect.objectContaining({
        old_path: '/test/vault/old-name.md',
        new_title: 'New Name',
        old_title: 'Old Name',
      }))
      expect(replaceEntry).toHaveBeenCalledWith(
        '/test/vault/old-name.md',
        expect.objectContaining({ path: '/test/vault/new-name.md', title: 'New Name' }),
      )
      expect(onPathRenamed).toHaveBeenCalledWith('/test/vault/old-name.md', '/test/vault/new-name.md')
    })

    it('routes undoable frontmatter changes to the renamed note path', async () => {
      const oldPath = '/test/vault/old-name.md'
      const newPath = '/test/vault/new-name.md'
      const entry = makeEntry({
        path: oldPath,
        filename: 'old-name.md',
        title: 'Old Name',
        status: 'Active',
      })
      const config = { ...makeConfig([entry]), onPathRenamed: vi.fn(), replaceEntry: vi.fn() }

      vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
        if (cmd === "rename_document") return { new_path: newPath, updated_files: 1 }
        if (cmd === 'read_document_source') return '---\ntitle: New Name\nstatus: Done\n---\n# New Name\n'
        if (cmd === 'save_document_source') return undefined
        return ''
      })

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => { result.current.handleSelectDocument(entry) })
      await act(async () => {
        await result.current.handleUpdateFrontmatter(oldPath, 'status', 'Done')
      })
      await act(async () => {
        await result.current.handleRenameDocument(oldPath, 'New Name', '/test/vault', config.replaceEntry)
      })
      vi.mocked(mockInvoke).mockClear()

      await act(async () => {
        await result.current.handleUndo()
      })

      const savePathsAfterUndo = savedDocumentContentPaths()

      expect(savePathsAfterUndo).toContain(newPath)
      expect(savePathsAfterUndo).not.toContain(oldPath)
      expect(updateEntry).toHaveBeenCalledWith(newPath, expect.objectContaining({ status: 'Active' }))

      vi.mocked(mockInvoke).mockClear()
      vi.mocked(updateEntry).mockClear()

      await act(async () => {
        await result.current.handleRedo()
      })

      const savePathsAfterRedo = savedDocumentContentPaths()

      expect(savePathsAfterRedo).toContain(newPath)
      expect(savePathsAfterRedo).not.toContain(oldPath)
      expect(updateEntry).toHaveBeenCalledWith(newPath, expect.objectContaining({ status: 'Done' }))
    })

    it('handleUpdateFrontmatter does not trigger rename for non-title keys', async () => {
      const config = makeConfig()
      vi.mocked(mockInvoke).mockResolvedValue('')

      const { result } = renderHook(() => useDocumentActions(config))

      await act(async () => {
        await result.current.handleUpdateFrontmatter('/vault/note.md', 'status', 'Done')
      })

      expect(mockInvoke).not.toHaveBeenCalledWith("rename_document", expect.anything())
    })
  })
})
