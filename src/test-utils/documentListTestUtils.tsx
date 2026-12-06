import type { ComponentProps } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, vi } from 'vitest'
import { DocumentList } from '../components/DocumentList'
import type { FileEntry, DocumentNavigationSelection } from '../types'

type DocumentListProps = ComponentProps<typeof DocumentList>

export const allSelection: DocumentNavigationSelection = { kind: 'filter', filter: 'all' }

export const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/test.md',
  filename: 'test.md',
  title: 'Test',
  isA: null,
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: null,
  createdAt: null,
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
  hasH1: false,
  ...overrides,
})

export const mockEntries: FileEntry[] = [
  makeEntry({
    path: '/Users/example/Ink/project/26q1-ink-app.md',
    filename: '26q1-ink-app.md',
    title: 'Build Ink App',
    isA: 'Project',
    relatedTo: ['[[topic/software-development]]'],
    status: 'Active',
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 1024,
    snippet: 'Build a personal knowledge management app.',
    relationships: {
      'Related to': ['[[topic/software-development]]'],
    },
  }),
  makeEntry({
    path: '/Users/example/Ink/note/facebook-ads-strategy.md',
    filename: 'facebook-ads-strategy.md',
    title: 'Facebook Ads Strategy',
    isA: 'Note',
    belongsTo: ['[[project/26q1-ink-app]]'],
    relatedTo: ['[[topic/growth]]'],
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 847,
    snippet: 'Lookalike audiences convert 3x better.',
    relationships: {
      'Belongs to': ['[[project/26q1-ink-app]]'],
      'Related to': ['[[topic/growth]]'],
    },
  }),
  makeEntry({
    path: '/Users/example/Ink/person/matteo-cellini.md',
    filename: 'matteo-cellini.md',
    title: 'Matteo Cellini',
    isA: 'Person',
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 320,
    snippet: 'Sponsorship manager.',
  }),
  makeEntry({
    path: '/Users/example/Ink/event/2026-02-14-kickoff.md',
    filename: '2026-02-14-kickoff.md',
    title: 'Kickoff Meeting',
    isA: 'Event',
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 512,
    snippet: 'Project kickoff meeting notes.',
  }),
  makeEntry({
    path: '/Users/example/Ink/topic/software-development.md',
    filename: 'software-development.md',
    title: 'Software Development',
    isA: 'Topic',
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 256,
    snippet: 'Frontend, backend, and systems programming.',
  }),
]

export const makeIndexedEntry = (index: number, overrides?: Partial<FileEntry>): FileEntry =>
  makeEntry({
    path: `/vault/note/note-${index}.md`,
    filename: `note-${index}.md`,
    title: `Note ${index}`,
    isA: 'Note',
    modifiedAt: 1700000000 - index * 60,
    fileSize: 500,
    snippet: `Content of note ${index}`,
    ...overrides,
  })

export const makeTypeDefinition = (title: string, displayProps: string[] = []): FileEntry =>
  makeEntry({
    path: `/vault/type/${title.toLowerCase()}.md`,
    filename: `${title.toLowerCase()}.md`,
    title,
    isA: 'Type',
    listPropertiesDisplay: displayProps,
  })

export function createDocumentListSpies() {
  return {
    onSelectDocument: vi.fn(),
    onReplaceActiveTab: vi.fn(),
    onCreateDocument: vi.fn(),
  }
}

export function buildDocumentListProps(overrides: Partial<DocumentListProps> = {}) {
  const spies = createDocumentListSpies()
  const props: DocumentListProps = {
    entries: mockEntries,
    selection: allSelection,
    selectedDocument: null,
    onSelectDocument: spies.onSelectDocument,
    onReplaceActiveTab: spies.onReplaceActiveTab,
    onCreateDocument: spies.onCreateDocument,
    ...overrides,
  }

  return { props, ...spies }
}

export function makeBookTypeEntries(
  displayProps: string[] = [],
  entryOverrides: Parameters<typeof makeEntry>[0] = {},
) {
  return [
    makeTypeDefinition('Book', displayProps),
    makeEntry({
      path: '/vault/book.md',
      filename: 'book.md',
      title: 'Book Note',
      isA: 'Book',
      createdAt: 1700000000,
      ...entryOverrides,
    }),
  ]
}

const noop = () => undefined
const DOCUMENT_LIST_SEARCH_SETTLE_TIMEOUT_MS = 3_000

export async function searchDocumentList(query: string) {
  const searchInput = screen.queryByPlaceholderText('Search files')
  if (!searchInput) fireEvent.click(screen.getByTitle('Search files'))
  fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: query } })
  await waitFor(() => {
    expect(screen.getByTestId("document-list-search-loading")).toBeInTheDocument()
  }, { timeout: DOCUMENT_LIST_SEARCH_SETTLE_TIMEOUT_MS })
  await waitFor(() => {
    expect(screen.queryByTestId("document-list-search-loading")).not.toBeInTheDocument()
  }, { timeout: DOCUMENT_LIST_SEARCH_SETTLE_TIMEOUT_MS })
}

export function renderBookDocumentList({
  displayProps = ['Priority'],
  entryOverrides = {},
  selection = allSelection,
  allDocumentsDocumentListProperties,
  onUpdateAllDocumentsDocumentListProperties = noop,
}: {
  displayProps?: string[]
  entryOverrides?: Parameters<typeof makeEntry>[0]
  selection?: NonNullable<Parameters<typeof renderDocumentList>[0]>['selection']
  allDocumentsDocumentListProperties?: string[] | null
  onUpdateAllDocumentsDocumentListProperties?: () => void
} = {}) {
  return renderDocumentList({
    entries: makeBookTypeEntries(displayProps, entryOverrides),
    selection,
    allDocumentsDocumentListProperties,
    onUpdateAllDocumentsDocumentListProperties,
  })
}

export function renderDocumentList(overrides: Partial<DocumentListProps> = {}) {
  const built = buildDocumentListProps(overrides)
  return {
    ...render(<DocumentList {...built.props} />),
    ...built,
  }
}
