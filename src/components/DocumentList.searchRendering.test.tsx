import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  makeEntry,
  renderDocumentList,
  searchDocumentList,
  renderBookDocumentList,
} from '../test-utils/documentListTestUtils'

vi.mock('../hooks/useTabManagement', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useTabManagement')>()
  return { ...actual, prefetchDocumentContent: vi.fn() }
})

interface DocumentListSearchMockResult {
  metadata_type: string
  path: string
  score: number
  snippet: string
  title: string
}

function installFullTextSearchMocks({
  resultsByDocumentRoot,
}: {
  resultsByDocumentRoot: Record<string, DocumentListSearchMockResult[]>
}) {
  const originalContentHandler = window.__mockHandlers?.read_document_source
  const originalSearchHandler = window.__mockHandlers?.search_document_files
  const searchDocumentFiles = vi.fn((args?: Record<string, unknown>) => ({
    elapsed_ms: 7,
    mode: args?.mode,
    query: args?.query,
    results: resultsByDocumentRoot[String(args?.documentRootPath ?? '')] ?? [],
  }))
  const getDocumentContent = vi.fn(() => {
    throw new Error('Note-list full-text search should not read note content in React')
  })

  if (!window.__mockHandlers) window.__mockHandlers = {}
  window.__mockHandlers.search_document_files = searchDocumentFiles
  window.__mockHandlers.read_document_source = getDocumentContent

  return {
    getDocumentContent,
    restore: () => {
      window.__mockHandlers.search_document_files = originalSearchHandler
      window.__mockHandlers.read_document_source = originalContentHandler
    },
    searchDocumentFiles,
  }
}

async function expectOnlySearchMatch(title: string, matchingQuery: string, hiddenQuery: string) {
  await searchDocumentList(matchingQuery)
  expect(screen.getByText(title)).toBeInTheDocument()

  await searchDocumentList(hiddenQuery)
  expect(screen.queryByText(title)).not.toBeInTheDocument()
  expect(screen.getByText('No matching files')).toBeInTheDocument()
}

describe('DocumentList search rendering', () => {
  it('toggles the search input from the header action', () => {
    renderDocumentList()
    expect(screen.queryByPlaceholderText('Search files')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Search files'))
    expect(screen.getByPlaceholderText('Search files')).toBeInTheDocument()
  })

  it('filters by a case-insensitive search query', async () => {
    renderDocumentList()
    await searchDocumentList('facebook')
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.queryByText('Build Ink App')).not.toBeInTheDocument()
  })

  it('filters by snippet text when the title does not match', async () => {
    renderDocumentList({
      entries: [
        makeEntry({ path: '/vault/a.md', filename: 'a.md', title: 'Alpha Note', snippet: 'Routine body copy.' }),
        makeEntry({ path: '/vault/b.md', filename: 'b.md', title: 'Beta Note', snippet: 'Nebula-only snippet token.' }),
      ],
    })

    await searchDocumentList('nebula-only')

    expect(screen.getByText('Beta Note')).toBeInTheDocument()
    expect(screen.queryByText('Alpha Note')).not.toBeInTheDocument()
  })

  it('filters by full note content when the title and snippet do not match', async () => {
    const { getDocumentContent, restore, searchDocumentFiles } = installFullTextSearchMocks({
      resultsByDocumentRoot: {
        '/vault': [{
          metadata_type: 'Note',
          path: '/vault/b.md',
          score: 1,
          snippet: 'Private body match is intentionally not rendered here.',
          title: 'Beta Note',
        }],
      },
    })

    try {
      renderDocumentList({
        entries: [
          makeEntry({ path: '/vault/a.md', filename: 'a.md', title: 'Alpha Note', snippet: 'Routine body copy.' }),
          makeEntry({ path: '/vault/b.md', filename: 'b.md', title: 'Beta Note', snippet: 'Another public preview.' }),
        ],
      })

      await searchDocumentList('subterranean-keyword')

      await waitFor(() => {
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({
          documentRootPath: '/vault',
          query: 'subterranean-keyword',
          mode: 'keyword',
          excludeFrontmatter: true,
        }))
      })
      expect(getDocumentContent).not.toHaveBeenCalled()
      expect(screen.getByText('Beta Note')).toBeInTheDocument()
      expect(screen.queryByText('Alpha Note')).not.toBeInTheDocument()
      expect(screen.queryByText('Private body match is intentionally not rendered here.')).not.toBeInTheDocument()
    } finally {
      restore()
    }
  })

  it('ignores stale full-content results when the query changes before a slow search returns', async () => {
    const originalContentHandler = window.__mockHandlers?.read_document_source
    const originalSearchHandler = window.__mockHandlers?.search_document_files
    let resolveSlowSearch: ((response: {
      elapsed_ms: number
      results: DocumentListSearchMockResult[]
    }) => void) | null = null
    const searchDocumentFiles = vi.fn((args?: Record<string, unknown>) => {
      if (args?.query === 'slow-body') {
        return new Promise((resolve) => {
          resolveSlowSearch = resolve
        })
      }

      return Promise.resolve({
        elapsed_ms: 7,
        results: [],
      })
    })
    const getDocumentContent = vi.fn(() => {
      throw new Error('Note-list full-text search should not read note content in React')
    })

    if (!window.__mockHandlers) window.__mockHandlers = {}
    window.__mockHandlers.search_document_files = searchDocumentFiles
    window.__mockHandlers.read_document_source = getDocumentContent

    try {
      renderDocumentList({
        entries: [
          makeEntry({ path: '/vault/a.md', filename: 'a.md', title: 'Alpha Note', snippet: 'Routine body copy.' }),
          makeEntry({ path: '/vault/b.md', filename: 'b.md', title: 'Beta Note', snippet: 'Another public preview.' }),
        ],
      })

      fireEvent.click(screen.getByTitle('Search files'))
      fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'slow-body' } })

      await waitFor(() => {
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({
          query: 'slow-body',
          excludeFrontmatter: true,
        }))
      })

      fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'new-empty-query' } })

      await waitFor(() => {
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({
          query: 'new-empty-query',
          excludeFrontmatter: true,
        }))
      })
      await waitFor(() => {
        expect(screen.queryByTestId("document-list-search-loading")).not.toBeInTheDocument()
      })

      await act(async () => {
        resolveSlowSearch?.({
          elapsed_ms: 7,
          results: [{
            metadata_type: 'Note',
            path: '/vault/b.md',
            score: 1,
            snippet: 'Stale body hit from the previous query.',
            title: 'Beta Note',
          }],
        })
        await Promise.resolve()
      })

      expect(getDocumentContent).not.toHaveBeenCalled()
      expect(screen.queryByText('Beta Note')).not.toBeInTheDocument()
      expect(screen.getByText('No matching files')).toBeInTheDocument()
    } finally {
      window.__mockHandlers.search_document_files = originalSearchHandler
      window.__mockHandlers.read_document_source = originalContentHandler
    }
  })

  it('ignores full-content matches that only appear in hidden frontmatter', async () => {
    const { getDocumentContent, restore, searchDocumentFiles } = installFullTextSearchMocks({
      resultsByDocumentRoot: {
        '/vault': [],
      },
    })

    try {
      renderDocumentList({
        entries: [
          makeEntry({ path: '/vault/a.md', filename: 'a.md', title: 'Alpha Note', snippet: 'Routine body copy.' }),
          makeEntry({ path: '/vault/b.md', filename: 'b.md', title: 'Beta Note', snippet: 'Another public preview.' }),
        ],
      })

      await searchDocumentList('hidden-frontmatter-keyword')

      await waitFor(() => {
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({
          excludeFrontmatter: true,
        }))
      })
      expect(getDocumentContent).not.toHaveBeenCalled()
      expect(screen.queryByText('Alpha Note')).not.toBeInTheDocument()
      expect(screen.getByText('No matching files')).toBeInTheDocument()
    } finally {
      restore()
    }
  })

  it('runs full-content document-list search across visible workspaces', async () => {
    const { getDocumentContent, restore, searchDocumentFiles } = installFullTextSearchMocks({
      resultsByDocumentRoot: {
        '/team': [{
          metadata_type: 'Note',
          path: '/team/team-body-hit.md',
          score: 1,
          snippet: 'Private workspace body hit.',
          title: 'Team Body Hit',
        }],
      },
    })

    try {
      renderDocumentList({
        entries: [
          makeEntry({
            path: '/personal/personal-note.md',
            filename: 'personal-note.md',
            title: 'Personal Note',
            snippet: 'No body token here.',
            workspace: { id: 'personal', label: 'Personal', alias: 'PE', path: '/personal', shortLabel: 'PE', color: null, icon: null, available: true },
          }),
          makeEntry({
            path: '/team/team-body-hit.md',
            filename: 'team-body-hit.md',
            title: 'Team Body Hit',
            snippet: 'No body token here either.',
            workspace: { id: 'team', label: 'Team', alias: 'TE', path: '/team', shortLabel: 'TE', color: null, icon: null, available: true },
          }),
        ],
      })

      await searchDocumentList('workspace-only-keyword')

      await waitFor(() => {
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({ documentRootPath: '/personal', excludeFrontmatter: true }))
        expect(searchDocumentFiles).toHaveBeenCalledWith(expect.objectContaining({ documentRootPath: '/team', excludeFrontmatter: true }))
      })
      expect(getDocumentContent).not.toHaveBeenCalled()
      expect(screen.getByText('Team Body Hit')).toBeInTheDocument()
      expect(screen.queryByText('Personal Note')).not.toBeInTheDocument()
    } finally {
      restore()
    }
  })

  it('filters by visible property values and ignores hidden properties', async () => {
    renderBookDocumentList({
      entryOverrides: {
        title: 'Property Search Note',
        properties: { Priority: 'Boarding Window', Owner: 'Hidden Owner Value' },
      },
      allDocumentsDocumentListProperties: null,
    })

    await expectOnlySearchMatch('Property Search Note', 'boarding window', 'hidden owner value')
  })

  it('uses the active all-notes columns when filtering by visible property values', async () => {
    renderBookDocumentList({
      entryOverrides: {
        title: 'Override Search Note',
        properties: { Priority: 'Hidden Priority', Owner: 'Visible Owner Value' },
      },
      allDocumentsDocumentListProperties: ['Owner'],
    })

    await expectOnlySearchMatch('Override Search Note', 'visible owner value', 'hidden priority')
  })

  it('keeps the document-list search input full width and shows inline search controls while loading', async () => {
    vi.useFakeTimers()
    try {
      renderDocumentList({
        entries: [
          makeEntry({ path: '/vault/a.md', filename: 'a.md', title: 'Alpha Strategy' }),
          makeEntry({ path: '/vault/b.md', filename: 'b.md', title: 'Beta Note' }),
        ],
      })

      fireEvent.click(screen.getByTitle('Search files'))
      fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'strategy' } })

      const searchInput = screen.getByPlaceholderText('Search files')
      expect(searchInput).toHaveClass('pr-16')
      expect(searchInput.parentElement).toHaveClass('relative', 'flex-1')
      expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument()
      expect(screen.getByTestId("document-list-search-loading")).toBeInTheDocument()
      expect(screen.queryByText('Searching...')).not.toBeInTheDocument()

      await act(async () => {
        vi.advanceTimersByTime(180)
      })
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })

      expect(screen.queryByTestId("document-list-search-loading")).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
