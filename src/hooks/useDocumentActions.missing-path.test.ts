import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { useDocumentActions, type DocumentActionsConfig } from './useDocumentActions'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn(),
}))

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/test/vault/missing.md',
  filename: 'missing.md',
  title: 'Missing Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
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

function makeConfig(overrides: Partial<DocumentActionsConfig> = {}): DocumentActionsConfig {
  return {
    addEntry: vi.fn(),
    removeEntry: vi.fn(),
    entries: [makeEntry()],
    reloadDocumentRoot: vi.fn().mockResolvedValue([]),
    setToastMessage: vi.fn(),
    updateEntry: vi.fn(),
    documentRootPath: '/test/vault',
    ...overrides,
  }
}

async function openDocumentForFrontmatterRecovery(
  result: { current: ReturnType<typeof useDocumentActions> },
  entry: FileEntry,
) {
  vi.mocked(mockInvoke).mockResolvedValue('# Missing Note\n')
  await act(async () => {
    await result.current.handleSelectDocument(entry)
  })
  vi.mocked(isTauri).mockReturnValue(true)
  vi.mocked(invoke).mockRejectedValueOnce(new Error('File does not exist: /test/vault/missing.md'))
}

function expectMissingFrontmatterRecovery(
  result: { current: ReturnType<typeof useDocumentActions> },
  config: DocumentActionsConfig,
) {
  expect(result.current.tabs).toEqual([])
  expect(result.current.activeTabPath).toBeNull()
  expect(config.reloadDocumentRoot).toHaveBeenCalledTimes(1)
  expect(config.setToastMessage).toHaveBeenCalledWith(
    '"Missing Note" could not be opened because its file is missing or moved.',
  )
}

describe('useNoteActions missing-path recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(invoke).mockReset()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  it('reloads document root state and shows a toast when the selected note path is gone', async () => {
    vi.mocked(mockInvoke).mockRejectedValueOnce(new Error('File does not exist: /test/vault/missing.md'))
    const config = makeConfig()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useDocumentActions(config))

    await act(async () => {
      await result.current.handleSelectDocument(makeEntry())
    })

    expect(result.current.tabs).toEqual([])
    expect(result.current.activeTabPath).toBeNull()
    expect(config.reloadDocumentRoot).toHaveBeenCalledTimes(1)
    expect(config.setToastMessage).toHaveBeenCalledWith(
      '"Missing Note" could not be opened because its file is missing or moved.',
    )
    warnSpy.mockRestore()
  })

  it('recovers from missing stale sidebar entries with incomplete string metadata', async () => {
    vi.mocked(mockInvoke).mockRejectedValueOnce(new Error('File does not exist: /test/vault/reloaded.md'))
    const staleEntry = {
      ...makeEntry({ path: '/test/vault/reloaded.md' }),
      filename: undefined,
      title: undefined,
    } as unknown as FileEntry
    const config = makeConfig()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useDocumentActions(config))

    await act(async () => {
      await result.current.handleSelectDocument(staleEntry)
    })

    expect(result.current.tabs).toEqual([])
    expect(result.current.activeTabPath).toBeNull()
    expect(config.reloadDocumentRoot).toHaveBeenCalledTimes(1)
    expect(config.setToastMessage).toHaveBeenCalledWith(
      '"Note" could not be opened because its file is missing or moved.',
    )
    warnSpy.mockRestore()
  })

  it('shows a toast without reloading the document root when note content is not valid UTF-8 text', async () => {
    vi.mocked(mockInvoke).mockRejectedValueOnce(new Error('File is not valid UTF-8 text: /test/vault/bad.csv'))
    const config = makeConfig({ entries: [makeEntry({ path: '/test/vault/bad.csv', filename: 'bad.csv', title: 'bad.csv', fileKind: 'text' })] })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useDocumentActions(config))

    await act(async () => {
      await result.current.handleSelectDocument(makeEntry({ path: '/test/vault/bad.csv', filename: 'bad.csv', title: 'bad.csv', fileKind: 'text' }))
    })

    expect(result.current.tabs).toEqual([])
    expect(result.current.activeTabPath).toBeNull()
    expect(config.reloadDocumentRoot).not.toHaveBeenCalled()
    expect(config.setToastMessage).toHaveBeenCalledWith(
      '"bad.csv" could not be opened because it is not valid UTF-8 text.',
    )
    warnSpy.mockRestore()
  })

  it('reloads and clears the active tab when a frontmatter write targets a deleted note file', async () => {
    const entry = makeEntry()
    const config = makeConfig({ entries: [entry] })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useDocumentActions(config))

    await openDocumentForFrontmatterRecovery(result, entry)
    await act(async () => {
      await result.current.handleUpdateFrontmatter(entry.path, 'status', 'Done')
    })

    expectMissingFrontmatterRecovery(result, config)
    expect(config.updateEntry).not.toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  it('still rejects silent frontmatter writes after running missing-note recovery', async () => {
    const entry = makeEntry()
    const config = makeConfig({ entries: [entry] })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useDocumentActions(config))

    await openDocumentForFrontmatterRecovery(result, entry)
    let thrown: unknown

    await act(async () => {
      try {
        await result.current.handleUpdateFrontmatter(entry.path, '_archived', true, { silent: true })
      } catch (err) {
        thrown = err
      }
    })

    expect(thrown).toBeInstanceOf(Error)
    expectMissingFrontmatterRecovery(result, config)
    warnSpy.mockRestore()
  })
})
