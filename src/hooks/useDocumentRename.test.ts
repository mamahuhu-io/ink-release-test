import { makeRenameEntry as makeEntry } from '../test-utils/documentEntryFixtures'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { useDocumentRename, performRename, performFilenameRename, performMoveDocumentToFolder, performMoveDocumentToRoot } from './useDocumentRename'
import { invoke } from '@tauri-apps/api/core'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))



const makeWorkspace = (path: string, alias = 'workspace'): NonNullable<FileEntry['workspace']> => ({
  id: alias,
  label: alias,
  alias,
  path,
  shortLabel: alias.slice(0, 2).toUpperCase(),
  color: null,
  icon: null,
  available: true,
})

describe('useNoteRename hook', () => {
  const setToastMessage = vi.fn()
  const setTabs = vi.fn((fn: (prev: unknown[]) => unknown[]) => fn([]))
  const handleSwitchTab = vi.fn()
  const updateTabContent = vi.fn()
  const activeTabPathRef = { current: null as string | null }

  type RenameDocumentResult = {
    new_path: string
    updated_files: number
    failed_updates: number
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
    activeTabPathRef.current = null
  })

  const stubRenameDocument = (
    renameResult: RenameDocumentResult,
    content = '# New\n',
  ) => {
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "rename_document") return renameResult
      if (cmd === 'read_document_source') return content
      return ''
    })
  }

  const renderUseDocumentRename = (entries: FileEntry[] = []) =>
    renderHook(() => useDocumentRename(
      { entries, setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

  const runHandleRenameDocument = async ({
    path = '/vault/old.md',
    entries = [],
    renameResult = { new_path: '/vault/new.md', updated_files: 0, failed_updates: 0 },
    activePath = null,
    onEntryRenamed = vi.fn(),
  }: {
    path?: string
    entries?: FileEntry[]
    renameResult?: RenameDocumentResult
    activePath?: string | null
    onEntryRenamed?: ReturnType<typeof vi.fn>
  } = {}) => {
    activeTabPathRef.current = activePath
    stubRenameDocument(renameResult)

    const { result } = renderUseDocumentRename(entries)
    await act(async () => {
      await result.current.handleRenameDocument(path, 'New', '/vault', onEntryRenamed)
    })

    return { onEntryRenamed }
  }

  it.each([
    { command: "rename_document",
      run: () => performRename({ path: '/documents/old.md', documentRootPath: '/documents', newTitle: 'New' }),
      args: { documentRootPath: '/documents', oldPath: '/documents/old.md', newTitle: 'New', oldTitle: null } },
    { command: "rename_document_filename",
      run: () => performFilenameRename({ path: '/documents/old.md', documentRootPath: '/documents', newFilenameStem: 'new' }),
      args: { documentRootPath: '/documents', oldPath: '/documents/old.md', newFilenameStem: 'new' } },
    { command: "move_document_to_folder",
      run: () => performMoveDocumentToFolder({ path: '/documents/old.md', documentRootPath: '/documents', folderPath: 'Projects' }),
      args: { documentRootPath: '/documents', oldPath: '/documents/old.md', folderPath: 'Projects' } },
    { command: "move_document_to_root",
      run: () => performMoveDocumentToRoot({ path: '/documents/old.md', sourceDocumentRootPath: '/documents', destinationDocumentRootPath: '/team' }),
      args: { sourceDocumentRootPath: '/documents', destinationDocumentRootPath: '/team', oldPath: '/documents/old.md', replacementTarget: null } },
  ])('sends only the new native root contract for $command', async ({ command, run, args }) => {
    vi.mocked(isTauri).mockReturnValue(true)
    await run()
    expect(invoke).toHaveBeenCalledWith(command, { args })
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('handleRenameNote calls rename_note and updates toast', async () => {
    const entry = makeEntry({ path: '/vault/old.md', title: 'Old' })
    const onEntryRenamed = vi.fn()
    await runHandleRenameDocument({
      entries: [entry],
      renameResult: { new_path: '/vault/new.md', updated_files: 2, failed_updates: 0 },
      onEntryRenamed,
    })

    expect(mockInvoke).toHaveBeenCalledWith("rename_document", expect.objectContaining({
      old_path: '/vault/old.md',
      new_title: 'New',
      old_title: 'Old',
    }))
    expect(setToastMessage).toHaveBeenCalledWith('Files with updated links: 2.')
    expect(onEntryRenamed).toHaveBeenCalled()
  })

  it.each([
    {
      name: 'title rename',
      command: "rename_document",
      oldPath: '/team/old.md',
      filename: 'old.md',
      title: 'Old',
      newPath: '/team/new.md',
      run: async (hook: ReturnType<typeof renderUseDocumentRename>['result']['current']) =>
        hook.handleRenameDocument('/team/old.md', 'New', '/personal', vi.fn()),
      expected: { old_path: '/team/old.md', old_title: 'Old' },
    },
    {
      name: 'filename rename',
      command: "rename_document_filename",
      oldPath: '/team/old-name.md',
      filename: 'old-name.md',
      title: 'Project Kickoff',
      newPath: '/team/manual-name.md',
      run: async (hook: ReturnType<typeof renderUseDocumentRename>['result']['current']) =>
        hook.handleRenameFilename('/team/old-name.md', 'manual-name', '/personal', vi.fn()),
      expected: { old_path: '/team/old-name.md', new_filename_stem: 'manual-name' },
    },
  ])('uses the note workspace root for $name even when the app-level document root path differs', async ({
    command,
    oldPath,
    filename,
    title,
    newPath,
    run,
    expected,
  }) => {
    const entry = makeEntry({
      path: oldPath,
      filename,
      title,
      workspace: makeWorkspace('/team', 'team'),
    })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === command) return { new_path: newPath, updated_files: 0, failed_updates: 0 }
      if (cmd === 'read_document_source') return '# New\n'
      return ''
    })
    const { result } = renderUseDocumentRename([entry])

    await act(async () => {
      await run(result.current)
    })

    expect(mockInvoke).toHaveBeenCalledWith(command, expect.objectContaining({
      document_root_path: '/team',
      ...expected,
    }))
  })

  it('handleRenameNote passes null old_title when entry not found', async () => {
    await runHandleRenameDocument()

    expect(mockInvoke).toHaveBeenCalledWith("rename_document", expect.objectContaining({ old_title: null }))
  })

  it('handleRenameNote shows error toast on failure', async () => {
    vi.mocked(mockInvoke).mockRejectedValueOnce(new Error('fail'))

    const { result } = renderHook(() => useDocumentRename(
      { entries: [], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    await act(async () => {
      await result.current.handleRenameDocument('/vault/old.md', 'New', '/vault', vi.fn())
    })

    expect(setToastMessage).toHaveBeenCalledWith('Could not rename the file. Check the name and try again.')
  })

  it('switches active tab when renamed note is active', async () => {
    await runHandleRenameDocument({
      entries: [makeEntry({ path: '/vault/old.md' })],
      activePath: '/vault/old.md',
    })

    expect(handleSwitchTab).toHaveBeenCalledWith('/vault/new.md')
  })

  it('switches active tab when macOS /tmp aliases identify the renamed note', async () => {
    await runHandleRenameDocument({
      path: '/tmp/vault/old.md',
      entries: [makeEntry({ path: '/private/tmp/vault/old.md' })],
      renameResult: { new_path: '/tmp/vault/new.md', updated_files: 0, failed_updates: 0 },
      activePath: '/private/tmp/vault/old.md',
    })

    expect(handleSwitchTab).toHaveBeenCalledWith('/tmp/vault/new.md')
  })

  it('handleRenameFilename renames the file while preserving the existing title', async () => {
    const entry = makeEntry({ path: '/vault/old-name.md', filename: 'old-name.md', title: 'Project Kickoff' })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "rename_document_filename") return { new_path: '/vault/manual-name.md', updated_files: 1, failed_updates: 0 }
      if (cmd === 'read_document_source') return '# Project Kickoff\n'
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    const onEntryRenamed = vi.fn()
    await act(async () => {
      await result.current.handleRenameFilename('/vault/old-name.md', 'manual-name', '/vault', onEntryRenamed)
    })

    expect(mockInvoke).toHaveBeenCalledWith("rename_document_filename", expect.objectContaining({
      old_path: '/vault/old-name.md',
      new_filename_stem: 'manual-name',
    }))
    expect(onEntryRenamed).toHaveBeenCalledWith(
      '/vault/old-name.md',
      expect.objectContaining({
        path: '/vault/manual-name.md',
        filename: 'manual-name.md',
        title: 'Project Kickoff',
      }),
      '# Project Kickoff\n',
    )
    expect(setToastMessage).toHaveBeenCalledWith('Files with updated links: 1.')
  })

  it('handleRenameFilename refreshes filename-derived fallback titles', async () => {
    const entry = makeEntry({
      path: '/vault/plan-assumptions.md',
      filename: 'plan-assumptions.md',
      title: 'Plan Assumptions',
      hasH1: false,
    })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "rename_document_filename") return { new_path: '/vault/business-plan-assumptions.md', updated_files: 0, failed_updates: 0 }
      if (cmd === 'read_document_source') return 'Body without an H1\n'
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    const onEntryRenamed = vi.fn()
    await act(async () => {
      await result.current.handleRenameFilename('/vault/plan-assumptions.md', 'business-plan-assumptions', '/vault', onEntryRenamed)
    })

    expect(onEntryRenamed).toHaveBeenCalledWith(
      '/vault/plan-assumptions.md',
      expect.objectContaining({
        path: '/vault/business-plan-assumptions.md',
        filename: 'business-plan-assumptions.md',
        title: 'Business Plan Assumptions',
      }),
      'Body without an H1\n',
    )
  })

  it('preserves active tab metadata when filename rename lands after a stale document root reload', async () => {
    const entry = makeEntry({ path: '/vault/untitled-1.md', filename: 'untitled-1.md', title: 'Fresh Title' })
    let tabs = [{ entry, content: '# Fresh Title\n' }]
    const setTabs = vi.fn((update: typeof tabs | ((prev: typeof tabs) => typeof tabs)) => {
      tabs = typeof update === 'function' ? update(tabs) : update
    })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "rename_document_filename") return { new_path: '/vault/fresh-title.md', updated_files: 0, failed_updates: 0 }
      if (cmd === 'read_document_source') return '# Fresh Title\n'
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [], setToastMessage },
      { tabs, setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    const onEntryRenamed = vi.fn()
    await act(async () => {
      await result.current.handleRenameFilename('/vault/untitled-1.md', 'fresh-title', '/vault', onEntryRenamed)
    })

    expect(tabs[0].entry).toEqual(expect.objectContaining({
      path: '/vault/fresh-title.md',
      filename: 'fresh-title.md',
      title: 'Fresh Title',
      isA: 'Note',
    }))
    expect(onEntryRenamed).toHaveBeenCalledWith(
      '/vault/untitled-1.md',
      expect.objectContaining({ title: 'Fresh Title', filename: 'fresh-title.md' }),
      '# Fresh Title\n',
    )
  })

  it('warns when rename succeeds but some backlink rewrites fail', async () => {
    const entry = makeEntry({ path: '/vault/old.md', title: 'Old' })
    await runHandleRenameDocument({
      entries: [entry],
      renameResult: { new_path: '/vault/new.md', updated_files: 1, failed_updates: 2 },
    })

    expect(setToastMessage).toHaveBeenCalledWith(
      'Files with updated links: 1. Files needing manual link updates: 2.',
    )
  })

  it('handleRenameFilename surfaces backend conflict errors', async () => {
    vi.mocked(mockInvoke).mockRejectedValueOnce(new Error('A file with that name already exists'))

    const { result } = renderHook(() => useDocumentRename(
      { entries: [makeEntry({ path: '/vault/old-name.md', filename: 'old-name.md' })], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    await act(async () => {
      await result.current.handleRenameFilename('/vault/old-name.md', 'manual-name', '/vault', vi.fn())
    })

    expect(setToastMessage).toHaveBeenCalledWith('A file with that name already exists.')
  })

  it('handleMoveNoteToFolder moves the note, keeps its title intact, and refreshes open backlinks', async () => {
    const entry = makeEntry({ path: '/vault/notes/project-kickoff.md', filename: 'project-kickoff.md', title: 'Project Kickoff' })
    const backlinkEntry = makeEntry({
      path: '/vault/index.md',
      filename: 'index.md',
      title: 'Index',
    })
    const reloadedBacklinkContent = '# Index\n\nMoved link: [[projects/project-kickoff]]\n'
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "move_document_to_folder") {
        return {
          new_path: '/vault/projects/project-kickoff.md',
          updated_files: 1,
          failed_updates: 0,
        }
      }
      if (cmd === 'read_document_source') {
        return args?.path === '/vault/index.md' ? reloadedBacklinkContent : '# Project Kickoff\n'
      }
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry, backlinkEntry], setToastMessage },
      {
        tabs: [
          { entry, content: '# Project Kickoff\n' },
          { entry: backlinkEntry, content: '# Index\n\nOld link: [[notes/project-kickoff]]\n' },
        ],
        setTabs,
        activeTabPathRef,
        handleSwitchTab,
        updateTabContent,
      },
    ))

    const onEntryRenamed = vi.fn()
    await act(async () => {
      await result.current.handleMoveDocumentToFolder('/vault/notes/project-kickoff.md', 'projects', '/vault', onEntryRenamed)
    })

    expect(mockInvoke).toHaveBeenCalledWith("move_document_to_folder", expect.objectContaining({
      old_path: '/vault/notes/project-kickoff.md',
      folder_path: 'projects',
    }))
    expect(onEntryRenamed).toHaveBeenCalledWith(
      '/vault/notes/project-kickoff.md',
      expect.objectContaining({
        path: '/vault/projects/project-kickoff.md',
        filename: 'project-kickoff.md',
        title: 'Project Kickoff',
      }),
      '# Project Kickoff\n',
    )
    expect(updateTabContent).toHaveBeenCalledWith('/vault/index.md', reloadedBacklinkContent)
    expect(setToastMessage).toHaveBeenCalledWith('Moved to "projects". Files with updated links: 1.')
  })

  it('normalizes folder move targets before sending them to the backend', async () => {
    const entry = makeEntry({ path: '/vault/notes/project-kickoff.md', filename: 'project-kickoff.md', title: 'Project Kickoff' })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "move_document_to_folder") {
        return {
          new_path: '/vault/projects/active/project-kickoff.md',
          updated_files: 0,
          failed_updates: 0,
        }
      }
      if (cmd === 'read_document_source') return '# Project Kickoff\n'
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    await act(async () => {
      await result.current.handleMoveDocumentToFolder('/vault/notes/project-kickoff.md', String.raw`/projects\active/`, '/vault', vi.fn())
    })

    expect(mockInvoke).toHaveBeenCalledWith("move_document_to_folder", expect.objectContaining({
      folder_path: 'projects/active',
    }))
    expect(setToastMessage).toHaveBeenCalledWith('Moved to "active".')
  })

  it('handleMoveNoteToWorkspace moves the note to a different workspace', async () => {
    const sourceWorkspace = makeWorkspace('/personal', 'personal')
    const destinationWorkspace = makeWorkspace('/team', 'team')
    destinationWorkspace.label = 'Team'
    const entry = makeEntry({
      path: '/personal/notes/project-kickoff.md',
      filename: 'project-kickoff.md',
      title: 'Project Kickoff',
      workspace: sourceWorkspace,
    })
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string) => {
      if (cmd === "move_document_to_root") {
        return {
          new_path: '/team/notes/project-kickoff.md',
          updated_files: 1,
          failed_updates: 0,
        }
      }
      if (cmd === 'read_document_source') return '# Project Kickoff\n'
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry], setToastMessage },
      { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
    ))

    const onEntryRenamed = vi.fn()
    await act(async () => {
      await result.current.handleMoveDocumentToRoot(
        '/personal/notes/project-kickoff.md',
        destinationWorkspace,
        '/personal',
        onEntryRenamed,
      )
    })

    expect(mockInvoke).toHaveBeenCalledWith("move_document_to_root", expect.objectContaining({
      source_document_root_path: '/personal',
      destination_document_root_path: '/team',
      old_path: '/personal/notes/project-kickoff.md',
      replacement_target: 'team/notes/project-kickoff',
    }))
    expect(onEntryRenamed).toHaveBeenCalledWith(
      '/personal/notes/project-kickoff.md',
      expect.objectContaining({
        path: '/team/notes/project-kickoff.md',
        filename: 'project-kickoff.md',
        workspace: destinationWorkspace,
      }),
      '# Project Kickoff\n',
    )
    expect(setToastMessage).toHaveBeenCalledWith('Moved to "Team". Files with updated links: 1.')
  })

  it('refreshes open backlinks after moving a note between workspaces', async () => {
    const sourceWorkspace = makeWorkspace('/personal', 'personal')
    const destinationWorkspace = makeWorkspace('/team', 'team')
    destinationWorkspace.label = 'Team'
    const entry = makeEntry({
      path: '/personal/notes/project-kickoff.md',
      filename: 'project-kickoff.md',
      title: 'Project Kickoff',
      workspace: sourceWorkspace,
    })
    const backlinkEntry = makeEntry({
      path: '/personal/index.md',
      filename: 'index.md',
      title: 'Index',
      workspace: sourceWorkspace,
    })
    const reloadedBacklinkContent = '# Index\n\nMoved link: [[team/notes/project-kickoff]]\n'
    vi.mocked(mockInvoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "move_document_to_root") {
        return {
          new_path: '/team/notes/project-kickoff.md',
          updated_files: 1,
          failed_updates: 0,
        }
      }
      if (cmd === 'read_document_source') {
        return args?.path === '/personal/index.md' ? reloadedBacklinkContent : '# Project Kickoff\n'
      }
      return ''
    })

    const { result } = renderHook(() => useDocumentRename(
      { entries: [entry, backlinkEntry], setToastMessage },
      {
        tabs: [
          { entry, content: '# Project Kickoff\n' },
          { entry: backlinkEntry, content: '# Index\n\nOld link: [[notes/project-kickoff]]\n' },
        ],
        setTabs,
        activeTabPathRef,
        handleSwitchTab,
        updateTabContent,
      },
    ))

    await act(async () => {
      await result.current.handleMoveDocumentToRoot(
        '/personal/notes/project-kickoff.md',
        destinationWorkspace,
        '/personal',
        vi.fn(),
      )
    })

    expect(updateTabContent).toHaveBeenCalledWith('/personal/index.md', reloadedBacklinkContent)
    expect(setToastMessage).toHaveBeenCalledWith('Moved to "Team". Files with updated links: 1.')
  })
})
