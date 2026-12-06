import { render as testingLibraryRender } from '@testing-library/react'
import { createElement, type ReactElement, type ReactNode } from 'react'
import { vi, beforeEach } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import type { Settings } from './types'
import type { DocumentLocations } from './utils/documentLocationsStore'

// Provide a localStorage mock that supports all methods (jsdom's may be incomplete)
const localStorageMock = (() => {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
    key: (index: number) => Array.from(store.keys()).at(index) ?? null,
    get length() { return store.size },
  }
})()
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

// Mock @tauri-apps/api/core before importing App
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/api/window', async () => {
  const actual = await vi.importActual<typeof import('@tauri-apps/api/window')>('@tauri-apps/api/window')

  return {
    ...actual,
    getCurrentWindow: () => ({
      innerSize: vi.fn(async () => ({ toLogical: () => ({ width: 1400, height: 900 }) })),
      scaleFactor: vi.fn(async () => 1),
      setMinSize: vi.fn(async () => {}),
      setSize: vi.fn(async () => {}),
    }),
  }
})

// Mock mock-tauri module
const mockEntries = [
  {
    path: '/vault/test.md',
    filename: 'test.md',
    title: 'Test Project',
    isA: 'Project',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: 'Active',
    archived: false,
    owner: 'Luca',
    cadence: null,
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 1024,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null, sort: null,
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
  },
  {
    path: '/vault/dev.md',
    filename: 'dev.md',
    title: 'Software Development',
    isA: 'Topic',
    aliases: ['Dev'],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    owner: null,
    cadence: null,
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 256,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null, sort: null,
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
  },
]

const mockAllContent: Record<string, string> = {
  '/vault/test.md': '---\ntitle: Test Project\nis_a: Project\n---\n\n# Test Project\n\nSome content.',
  '/vault/dev.md': '---\ntitle: Software Development\nis_a: Topic\n---\n\n# Software Development\n',
}

const mockDocumentLocations = {
  recent_folders: [{ label: 'Test Vault', path: '/vault' }],
  selected_root: '/vault',

}

const mockDefaultDocumentRootPath = '/Users/mock/Documents/Getting Started'
const expectedDefaultDocumentRootPath = mockDefaultDocumentRootPath

function createSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    auto_pull_interval_minutes: null,
    telemetry_consent: true,
    crash_reporting_enabled: null,
    analytics_enabled: null,
    anonymous_id: null,
    release_channel: null,
    ...overrides,
  }
}

const mockCommandResults: Record<string, unknown> = {
  sync_document_asset_scope: null, authorize_document_file: ({ path }: { path: string }) => path,
  load_document_locations: mockDocumentLocations,
  save_document_locations: ({ locations }: { locations: DocumentLocations }) => {
    mockCommandResults.load_document_locations = structuredClone(locations)
    return structuredClone(locations)
  },
  list_document_files: mockEntries,
  list_document_folders: [],
  list_views: [],
  get_all_content: mockAllContent,
  get_modified_files: [],
  read_document_source: mockAllContent['/vault/test.md'] || '',
  save_document_source: null,
  read_file_entry: ({ path }: { path: string }) => mockEntries.find((entry) => entry.path === path) ?? null,
  sync_document_root_asset_scope_for_window: null,
  get_file_history: [],
  get_settings: createSettings(),
  is_git_repo: true,
  init_git_repo: null,
  git_pull: { status: 'up_to_date', message: 'Already up to date', updatedFiles: [], conflictFiles: [] },
  save_settings: null,
  check_document_root_exists: true,
  list_themes: [],
}

function buildNeighborhoodEntry({
  path,
  title,
  relatedRefs,
  outgoingLinks,
  modifiedAt,
}: {
  path: string
  title: string
  relatedRefs: string[]
  outgoingLinks: string[]
  modifiedAt: number
}) {
  return {
    path,
    filename: path.split('/').pop() ?? `${title.toLowerCase()}.md`,
    title,
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: relatedRefs,
    status: null,
    modifiedAt,
    createdAt: null,
    fileSize: 128,
    archived: false,
    snippet: '',
    wordCount: 12,
    relationships: relatedRefs.length > 0 ? { 'Related to': relatedRefs } : {},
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
    outgoingLinks,
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
  }
}

const neighborhoodEntries = [
  buildNeighborhoodEntry({
    path: '/vault/alpha.md',
    title: 'Alpha',
    relatedRefs: ['[[Beta]]'],
    outgoingLinks: ['Beta'],
    modifiedAt: 1700000003,
  }),
  buildNeighborhoodEntry({
    path: '/vault/beta.md',
    title: 'Beta',
    relatedRefs: ['[[Gamma]]'],
    outgoingLinks: ['Gamma'],
    modifiedAt: 1700000002,
  }),
  buildNeighborhoodEntry({
    path: '/vault/gamma.md',
    title: 'Gamma',
    relatedRefs: [],
    outgoingLinks: [],
    modifiedAt: 1700000001,
  }),
]

const neighborhoodContent: Record<string, string> = {
  '/vault/alpha.md': '# Alpha\n\n[[Beta]]',
  '/vault/beta.md': '# Beta\n\n[[Gamma]]',
  '/vault/gamma.md': '# Gamma',
}

function configureNeighborhoodDocumentRoot() {
  mockCommandResults.list_document_files = neighborhoodEntries
  mockCommandResults.get_all_content = neighborhoodContent
  mockCommandResults.read_document_source = ({ path }: { path: string }) => new Map(Object.entries(neighborhoodContent)).get(path) ?? ''
}

function configureNeighborhoodFavoritesDocumentRoot() {
  mockCommandResults.list_document_files = neighborhoodEntries.map((entry) =>
    entry.path === '/vault/alpha.md'
      ? { ...entry, favorite: true, favoriteIndex: 0 }
      : entry,
  )
  mockCommandResults.get_all_content = neighborhoodContent
  mockCommandResults.read_document_source = ({ path }: { path: string }) => new Map(Object.entries(neighborhoodContent)).get(path) ?? ''
}

function resetMockCommandResults() {
  Object.assign(mockCommandResults, {
    sync_document_asset_scope: null, authorize_document_file: ({ path }: { path: string }) => path,
  load_document_locations: mockDocumentLocations,
  save_document_locations: ({ locations }: { locations: DocumentLocations }) => {
    mockCommandResults.load_document_locations = structuredClone(locations)
    return structuredClone(locations)
  },
    list_document_files: mockEntries,
    list_document_folders: [],
    list_views: [],
    get_all_content: mockAllContent,
    get_modified_files: [],
    read_document_source: mockAllContent['/vault/test.md'] || '',
    save_document_source: null,
    read_file_entry: ({ path }: { path: string }) => mockEntries.find((entry) => entry.path === path) ?? null,
    sync_document_root_asset_scope_for_window: null,
    get_file_history: [],
    get_settings: createSettings(),
    is_git_repo: true,
    init_git_repo: null,
    save_settings: null,
    check_document_root_exists: true,
    list_themes: [],
  })
}

function resolveMockCommandResult(cmd: string, args?: unknown) {
  const result = Reflect.get(mockCommandResults, cmd) as unknown
  return typeof result === 'function'
    ? (result as (input?: unknown) => unknown)(args)
    : result ?? null
}

vi.mock('./mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn(async (cmd: string, args?: unknown) => resolveMockCommandResult(cmd, args)),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
}))

// Mock ai-chat utilities
vi.mock('./utils/ai-chat', async () => {
  const actual = await vi.importActual<typeof import('./utils/ai-chat')>('./utils/ai-chat')

  return {
    ...actual,
  }
})

vi.mock('./hooks/useDocumentChangeBridge', async () => {
  const actual = await vi.importActual<typeof import('./hooks/useDocumentChangeBridge')>('./hooks/useDocumentChangeBridge')
  return { useDocumentChangeBridge: vi.fn(actual.useDocumentChangeBridge) }
})

vi.mock('./utils/streamAiAgent', () => ({
  streamAiAgent: vi.fn(async () => {}),
}))

vi.mock('./hooks/useUpdater', async () => {
  const actual = await vi.importActual<typeof import('./hooks/useUpdater')>('./hooks/useUpdater')

  return {
    ...actual,
    useUpdater: vi.fn(() => ({
      status: { state: 'idle' },
      actions: {
        checkForUpdates: vi.fn(async () => ({ kind: 'up-to-date' })),
        startDownload: vi.fn(),
        openReleaseNotes: vi.fn(),
        dismiss: vi.fn(),
      },
    })),
    restartApp: vi.fn(),
  }
})

// Mock BlockNote components (they need DOM APIs not available in jsdom)
vi.mock('@blocknote/core', () => ({
  audioParse: vi.fn(() => undefined), createAudioBlockConfig: vi.fn(() => ({})),
  BlockNoteSchema: { create: () => ({ extend: () => ({}) }) },
  createCodeBlockSpec: vi.fn(() => ({})),
  createExtension: (factory: unknown) => () => factory,
  createStyleSpec: vi.fn(() => ({})),
  createVideoBlockConfig: vi.fn(() => ({})), defaultInlineContentSpecs: {},
  filterSuggestionItems: vi.fn(() => []), videoParse: vi.fn(() => undefined),
}))

vi.mock('@blocknote/code-block', () => ({ codeBlockOptions: {} }))

vi.mock('@blocknote/core/extensions', () => ({ filterSuggestionItems: vi.fn(() => []) }))

vi.mock('@blocknote/react', () => {
  const blockNoteEditor = {
    tryParseMarkdownToBlocks: async () => [],
    replaceBlocks: () => {},
    document: [],
    insertInlineContent: () => {},
    setTextCursorPosition: () => {},
    focus: () => {},
    domElement: null,
    onChange: () => () => {},
    onMount: (cb: () => void) => { cb(); return () => {} },
  }

  return {
    AudioBlock: () => null, AudioToExternalHTML: () => null,
    createReactBlockSpec: () => () => ({}),
    createReactInlineContentSpec: () => ({ render: () => null }),
    VideoBlock: () => null, VideoToExternalHTML: () => null,
    BlockNoteViewRaw: ({ children, editable }: { children?: ReactNode; editable?: boolean }) => (
      createElement('div', { 'data-testid': 'blocknote-view', 'data-editable': editable !== false ? 'true' : 'false' },
        createElement('div', { contentEditable: editable !== false, suppressContentEditableWarning: true, 'data-testid': 'mock-editor' }, 'mock editor'), children)
    ),
    LinkToolbar: ({ children }: { children?: ReactNode }) => children,
    ComponentsContext: {
      Provider: ({ children }: { children?: ReactNode }) => children,
    },
    useCreateBlockNote: () => blockNoteEditor,
    useBlockNoteEditor: () => blockNoteEditor,
    LinkToolbarController: () => null,
    EditLinkButton: () => null,
    DeleteLinkButton: () => null,
    SideMenuController: () => null,
    SuggestionMenuController: () => null,
    GridSuggestionMenuController: () => null,
    useComponentsContext: () => ({
      LinkToolbar: {
        Button: ({
          children,
          label,
          onClick,
        }: { children?: ReactNode; label?: string; onClick?: () => void }) => (
          createElement('button', { onClick, type: 'button' }, label, children)
        ),
      },
    }),
    useDictionary: () => ({
      link_toolbar: {
        open: { tooltip: 'Open in a new tab' },
      },
    }),
  }
})

vi.mock('@blocknote/mantine', () => ({
  components: {},
  BlockNoteView: ({ children }: { children?: React.ReactNode }) => createElement('div', { 'data-testid': 'blocknote-view' }, children),
}))

vi.mock('@blocknote/mantine/style.css', () => ({}))

vi.mock('./components/inkEditorFormatting', () => ({
  InkFormattingToolbar: () => null,
  InkFormattingToolbarController: () => null,
}))

import { TooltipProvider } from './components/ui/tooltip'
import { useUpdater } from './hooks/useUpdater'
import { isTauri } from './mock-tauri/index'

const AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME = 'ink:ai-agents-onboarding-dismissed'
const CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME = 'ink:claude-code-onboarding-dismissed'
const SLOW_APP_READY_TIMEOUT_MS = 10_000

function render(ui: ReactElement, options?: Parameters<typeof testingLibraryRender>[1]) {
  return testingLibraryRender(ui, {
    wrapper: ({ children }) => createElement(TooltipProvider, null, children),
    ...options,
  })
}

function createMockUpdaterResult(
  checkForUpdates: () => Promise<{ kind: 'up-to-date' } | { kind: 'available'; version: string; displayVersion: string } | { kind: 'error'; message: string }> = async () => ({ kind: 'up-to-date' }),
) {
  return {
    status: { state: 'idle' as const },
    actions: {
      checkForUpdates,
      startDownload: vi.fn(),
      openReleaseNotes: vi.fn(),
      dismiss: vi.fn(),
    },
  }
}


export function registerAppTestSetup() {
  beforeEach(() => {
    vi.clearAllMocks()
    resetMockCommandResults()
    vi.mocked(invoke).mockImplementation(async (cmd: string, args?: unknown) => resolveMockCommandResult(cmd, args))
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(useUpdater).mockReturnValue(createMockUpdaterResult())
    localStorage.clear()
    window.history.replaceState({}, '', '/')
    localStorage.setItem(CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME, '1')
  })

}

export { configureNeighborhoodDocumentRoot, configureNeighborhoodFavoritesDocumentRoot, render, createSettings, createMockUpdaterResult, mockCommandResults, mockEntries, mockAllContent, mockDocumentLocations, expectedDefaultDocumentRootPath, mockDefaultDocumentRootPath, neighborhoodEntries, AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME, CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME, SLOW_APP_READY_TIMEOUT_MS }
