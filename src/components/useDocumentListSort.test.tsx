import { LEGACY_APP_STORAGE_KEYS } from '../test/legacyAppStorage'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DocumentList } from './DocumentList'
import { APP_STORAGE_KEYS } from '../constants/appStorage'
import type { FileEntry, DocumentNavigationSelection } from '../types'

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
  }
})()
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })

function makeEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    path: '/test/note.md', filename: 'note.md', title: 'Test Note',
    isA: 'Note', aliases: [], belongsTo: [], relatedTo: [],
    status: null, owner: null, cadence: null, archived: false,
    modifiedAt: 1700000000,
    createdAt: null, fileSize: 100, snippet: '', wordCount: 0,
    relationships: {}, icon: null, color: null, order: null,
    sidebarLabel: null, template: null, sort: null,
    outgoingLinks: [], properties: {},
    ...overrides,
  }
}

const noop = vi.fn()

function storeListSort(option: string, direction: 'asc' | 'desc') {
  localStorageMock.setItem(APP_STORAGE_KEYS.sortPreferences, JSON.stringify({ '__list__': { option, direction } }))
}

function renderWithPrioritySort(entries: FileEntry[]) {
  storeListSort('property:priority', 'asc')
  renderDocumentList({ entries, selection: { kind: 'filter', filter: 'all' } })
}

function expectVisibleDocumentOrder(expectedTitles: string[]) {
  const expectedTitleSet = new Set(expectedTitles)
  const items = screen.getAllByText((content) => expectedTitleSet.has(content))
  expect(items.map((item) => item.textContent)).toEqual(expectedTitles)
}

function renderDocumentList(props: {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  onUpdateTypeSort?: (path: string, key: string, value: string | number | boolean | string[] | null) => void
  updateEntry?: (path: string, patch: Partial<FileEntry>) => void
}) {
  return render(
    <DocumentList
      entries={props.entries}
      selection={props.selection}
      selectedDocument={null}
      onSelectDocument={noop}
      onReplaceActiveTab={noop}
      onCreateDocument={noop}
      onUpdateTypeSort={props.onUpdateTypeSort}
      updateEntry={props.updateEntry}
    />,
  )
}

beforeEach(() => { localStorageMock.clear() })

describe('useDocumentListSort (via DocumentList)', () => {
  it('renders notes sorted by modified date by default', () => {
    const entries = [
      makeEntry({ path: '/a.md', title: 'Alpha', modifiedAt: 1000 }),
      makeEntry({ path: '/b.md', title: 'Beta', modifiedAt: 3000 }),
      makeEntry({ path: '/c.md', title: 'Charlie', modifiedAt: 2000 }),
    ]
    renderDocumentList({ entries, selection: { kind: 'filter', filter: 'all' } })
    expectVisibleDocumentOrder(['Beta', 'Charlie', 'Alpha'])
  })

  it('keeps property sort safe when entries are missing the property', () => {
    renderWithPrioritySort([
      makeEntry({ path: '/a.md', title: 'Alpha', modifiedAt: 1000, properties: {} }),
      makeEntry({ path: '/b.md', title: 'Beta', modifiedAt: 3000, properties: {} }),
    ])
    expectVisibleDocumentOrder(['Alpha', 'Beta'])
    expect(screen.getByTestId('sort-button-__list__')).toHaveTextContent('priority')
  })

  it('uses property sort when property exists in entries', () => {
    renderWithPrioritySort([
      makeEntry({ path: '/b.md', title: 'Beta', modifiedAt: 3000, properties: { priority: 2 } }),
      makeEntry({ path: '/a.md', title: 'Alpha', modifiedAt: 1000, properties: { priority: 1 } }),
    ])
    expectVisibleDocumentOrder(['Alpha', 'Beta'])
  })

  it('ignores another application’s list sort preferences', () => {
    localStorageMock.setItem(LEGACY_APP_STORAGE_KEYS.sortPreferences, JSON.stringify({ '__list__': { option: 'title', direction: 'asc' } }))
    const entries = [
      makeEntry({ path: '/c.md', title: 'Charlie', modifiedAt: 3000 }),
      makeEntry({ path: '/a.md', title: 'Alpha', modifiedAt: 1000 }),
    ]

    renderDocumentList({ entries, selection: { kind: 'filter', filter: 'all' } })
    const items = screen.getAllByText(/Alpha|Charlie/)
    expect(items[0].textContent).toBe('Charlie')
    expect(items[1].textContent).toBe('Alpha')
  })
})
