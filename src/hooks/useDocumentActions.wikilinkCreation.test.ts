import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry, WorkspaceIdentity } from '../types'
import type { DocumentRoot } from '../models/documentRoots'
import { clearDocumentContentCache } from './documentContentCache'
import { pickFolder } from '../utils/folderPicker'
import { pickDocumentDestination } from '../utils/documentDialogs'
import { invoke } from '@tauri-apps/api/core'
import { useDraftDocumentActions } from './useDraftDocumentActions'
import type { DraftWorkspace } from './useDraftWorkspace'
import { useDocumentActions, type DocumentActionsConfig } from './useDocumentActions'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../utils/folderPicker', () => ({ pickFolder: vi.fn() }))
vi.mock('../utils/documentDialogs', () => ({ pickDocumentDestination: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))
vi.mock('./mockFrontmatterHelpers', () => ({
  updateMockFrontmatter: vi.fn(),
  deleteMockFrontmatterProperty: vi.fn(),
}))

function workspace(path: string, alias: string): WorkspaceIdentity {
  return {
    id: alias,
    label: alias,
    alias,
    path,
    shortLabel: alias.slice(0, 2).toUpperCase(),
    color: null,
    icon: null,
    available: true,
  }
}

function entry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: '/personal/projects/source.md',
    filename: 'source.md',
    title: 'Source',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 1,
    createdAt: 1,
    fileSize: 0,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    outgoingLinks: [],
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    properties: {},
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    hasH1: false,
    workspace: workspace('/personal', 'personal'),
    ...overrides,
  }
}

function config(entries: FileEntry[], documentRoots: DocumentRoot[]): DocumentActionsConfig {
  return {
    addEntry: vi.fn(),
    removeEntry: vi.fn(),
    entries,
    setToastMessage: vi.fn(),
    updateEntry: vi.fn(),
    documentRootPath: '/personal',
    preferredCreationRootPath: '/personal',
    documentRoots,
  }
}

async function openSourceAndFollow(target: string, options?: { entries?: FileEntry[]; sourceEntry?: FileEntry | null; documentRootPath?: string }) {
  const source = entry()
  const entries = options?.entries ?? [source]
  const documentRoots: DocumentRoot[] = [
    { label: 'Personal', path: '/personal', available: true },
    { label: 'Team', path: '/team', available: true },
  ]
  const documentConfig = config(entries, documentRoots)
  if (options?.documentRootPath !== undefined) {
    documentConfig.documentRootPath = options.documentRootPath
    documentConfig.documentRoots = []
  }
  const hook = renderHook(() => useDocumentActions(documentConfig))

  await act(async () => hook.result.current.handleSelectDocument(source))
  await act(async () => hook.result.current.handleNavigateWikilink(target, options?.sourceEntry))

  return { ...hook, documentConfig }
}

describe('unresolved wikilink creation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(mockInvoke).mockResolvedValue('')
    vi.mocked(invoke).mockResolvedValue('')
    vi.mocked(pickFolder).mockResolvedValue(null)
    vi.mocked(pickDocumentDestination).mockResolvedValue(null)
    clearDocumentContentCache()
  })

  it('does not create anywhere when a pathless source cancels destination selection', async () => {
    const { documentConfig } = await openSourceAndFollow('cancel-target', { sourceEntry: null, documentRootPath: '' })
    expect(pickFolder).toHaveBeenCalledOnce()
    expect(documentConfig.addEntry).not.toHaveBeenCalled()
    expect(mockInvoke).not.toHaveBeenCalledWith('save_document_source', expect.anything())
  })

  it('uses the explicitly chosen folder instead of the inactive file or stale preferred root', async () => {
    vi.mocked(pickFolder).mockResolvedValue('/chosen')
    const { documentConfig } = await openSourceAndFollow('chosen-topic', { sourceEntry: null, documentRootPath: '' })
    expect(documentConfig.addEntry).toHaveBeenCalledWith(expect.objectContaining({ path: '/chosen/chosen-topic.md' }))
    expect(mockInvoke).toHaveBeenCalledWith('save_document_source', expect.objectContaining({ path: '/chosen/chosen-topic.md' }))
  })

  it('authorizes only the chosen target file before native creation', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(pickFolder).mockResolvedValue('/chosen')
    await openSourceAndFollow('native-topic', { sourceEntry: null, documentRootPath: '' })
    expect(invoke).toHaveBeenCalledWith('authorize_document_file', { path: '/chosen/native-topic.md' })
    expect(invoke).toHaveBeenCalledWith('create_document_source', expect.objectContaining({ path: '/chosen/native-topic.md' }))
    const calls = vi.mocked(invoke).mock.calls.map(call => call[0])
    expect(calls.indexOf('authorize_document_file')).toBeLessThan(calls.indexOf('create_document_source'))
  })

  it('does not create a file when native authorization fails', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(pickFolder).mockResolvedValue('/chosen')
    vi.mocked(invoke).mockImplementation(async command => {
      if (command === 'authorize_document_file') throw new Error('Permission denied')
      return ''
    })
    await expect(openSourceAndFollow('denied-topic', { sourceEntry: null, documentRootPath: '' })).rejects.toThrow('Permission denied')
    expect(invoke).not.toHaveBeenCalledWith('create_document_source', expect.anything())
  })

  it('uses explicit file selection for a qualified pathless target without granting its folder', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(pickDocumentDestination).mockResolvedValue('/chosen/new-subdir/topic.md')
    vi.mocked(invoke).mockImplementation(async (command, args) => command === 'authorize_document_file' ? (args as { path: string }).path : '')
    const { documentConfig } = await openSourceAndFollow('new-subdir/topic', { sourceEntry: null, documentRootPath: '' })
    expect(pickDocumentDestination).toHaveBeenCalledWith('new-subdir/topic.md', 'en', 'new-subdir/topic.md')
    expect(pickFolder).not.toHaveBeenCalled()
    expect(invoke).toHaveBeenCalledWith('authorize_document_file', { path: '/chosen/new-subdir/topic.md' })
    expect(invoke).toHaveBeenCalledWith('create_document_source', expect.objectContaining({ path: '/chosen/new-subdir/topic.md' }))
    expect(documentConfig.addEntry).toHaveBeenCalledWith(expect.objectContaining({ path: '/chosen/new-subdir/topic.md' }))
  })

  it('does not authorize or create a qualified target after cancelling file selection', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const { documentConfig } = await openSourceAndFollow('new-subdir/topic', { sourceEntry: null, documentRootPath: '' })
    expect(pickDocumentDestination).toHaveBeenCalledOnce()
    expect(invoke).not.toHaveBeenCalledWith('authorize_document_file', expect.anything())
    expect(invoke).not.toHaveBeenCalledWith('create_document_source', expect.anything())
    expect(documentConfig.addEntry).not.toHaveBeenCalled()
  })

  it('uses the canonical file returned by authorization for qualified creation', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(pickDocumentDestination).mockResolvedValue('/alias/new-subdir/topic.md')
    vi.mocked(invoke).mockImplementation(async command => command === 'authorize_document_file' ? '/canonical/new-subdir/topic.md' : '')
    await openSourceAndFollow('new-subdir/topic', { sourceEntry: null, documentRootPath: '' })
    expect(invoke).toHaveBeenCalledWith('create_document_source', expect.objectContaining({ path: '/canonical/new-subdir/topic.md' }))
    expect(invoke).not.toHaveBeenCalledWith('create_document_source', expect.objectContaining({ path: '/alias/new-subdir/topic.md' }))
  })

  it('rejects relative browser destinations rather than writing under a stale root', async () => {
    vi.mocked(pickDocumentDestination).mockResolvedValue('relative/topic.md')
    await expect(openSourceAndFollow('new-subdir/topic', { sourceEntry: null, documentRootPath: '' })).rejects.toThrow('path is invalid')
    expect(mockInvoke).not.toHaveBeenCalledWith('save_document_source', expect.anything())
  })

  it('does not create a qualified target if its exact-file authorization fails', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(pickDocumentDestination).mockResolvedValue('/chosen/new-subdir/topic.md')
    vi.mocked(invoke).mockImplementation(async command => {
      if (command === 'authorize_document_file') throw new Error('Permission denied')
      return ''
    })
    await expect(openSourceAndFollow('new-subdir/topic', { sourceEntry: null, documentRootPath: '' })).rejects.toThrow('Permission denied')
    expect(invoke).not.toHaveBeenCalledWith('create_document_source', expect.anything())
  })

  it('reuses an already open external target without asking to create it again', async () => {
    const target = entry({ path: '/chosen/new-subdir/topic.md', filename: 'topic.md', title: 'Topic' })
    const drafts = { active: { kind: 'draft' }, documents: [], flush: vi.fn().mockResolvedValue(undefined), select: vi.fn(), report: vi.fn() } as unknown as DraftWorkspace
    const hook = renderHook(() => {
      const files = useDocumentActions(config([], []))
      return { files, managed: useDraftDocumentActions(files, drafts) }
    })
    await act(async () => hook.result.current.files.handleSelectDocument(target))
    await act(async () => hook.result.current.managed.handleNavigateWikilink('new-subdir/topic', null))
    expect(drafts.select).toHaveBeenCalledWith(null)
    expect(pickDocumentDestination).not.toHaveBeenCalled()
    expect(pickFolder).not.toHaveBeenCalled()
    expect(mockInvoke).not.toHaveBeenCalledWith('save_document_source', expect.anything())
  })

  it('returns to the existing managed file writer when the target is outside the index', async () => {
    const target = entry({ path: '/chosen/new-subdir/topic.md', filename: 'topic.md', title: 'Topic' })
    const drafts = { active: { kind: 'draft' }, documents: [{ kind: 'file', entry: target, id: 'existing-writer' }], flush: vi.fn().mockResolvedValue(undefined), select: vi.fn(), report: vi.fn() } as unknown as DraftWorkspace
    const hook = renderHook(() => {
      const files = useDocumentActions(config([], []))
      return { files, managed: useDraftDocumentActions(files, drafts) }
    })
    await act(async () => hook.result.current.managed.handleNavigateWikilink('new-subdir/topic', null))
    expect(drafts.select).toHaveBeenCalledWith('existing-writer')
    expect(hook.result.current.files.tabs).toHaveLength(0)
    expect(mockInvoke).not.toHaveBeenCalledWith('save_document_source', expect.anything())
  })

  it('creates an unqualified target beside the source note and opens it', async () => {
    const { result, documentConfig } = await openSourceAndFollow('new-note-topic')

    expect(documentConfig.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      path: '/personal/projects/new-note-topic.md',
      title: 'New Note Topic',
    }))
    expect(result.current.activeTabPath).toBe('/personal/projects/new-note-topic.md')
    expect(mockInvoke).toHaveBeenCalledWith('save_document_source', expect.objectContaining({
      path: '/personal/projects/new-note-topic.md',
      documentRootPath: '/personal',
    }))
  })

  it('uses the creation root for a pathless source instead of the hidden file folder', async () => {
    const { documentConfig } = await openSourceAndFollow('new-topic', { sourceEntry: null })
    expect(documentConfig.addEntry).toHaveBeenCalledWith(expect.objectContaining({ path: '/personal/new-topic.md' }))
    expect(pickDocumentDestination).not.toHaveBeenCalled()
    expect(pickFolder).not.toHaveBeenCalled()
  })

  it('honors a mounted workspace alias and path while preserving the display alias', async () => {
    const { result, documentConfig } = await openSourceAndFollow('team/roadmap/new-topic|Visible Label')

    expect(documentConfig.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      path: '/team/roadmap/new-topic.md',
      title: 'New Topic',
    }))
    expect(result.current.activeTabPath).toBe('/team/roadmap/new-topic.md')
  })

  it('navigates to an existing match without creating a duplicate', async () => {
    const target = entry({
      path: '/personal/projects/new-note-topic.md',
      filename: 'new-note-topic.md',
      title: 'New Note Topic',
    })
    const { result, documentConfig } = await openSourceAndFollow('new-note-topic', {
      entries: [entry(), target],
    })

    expect(result.current.activeTabPath).toBe(target.path)
    expect(documentConfig.addEntry).not.toHaveBeenCalled()
    expect(mockInvoke).not.toHaveBeenCalledWith('save_document_source', expect.anything())
  })
})
