import { SEARCH_ENTRIES as MOCK_ENTRIES, THREE_SEARCH_ENTRIES as THREE_RESULT_ENTRIES } from '../test-utils/documentEntryFixtures'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SearchPanel } from './SearchPanel'
import type { FileEntry } from '../types'

// Mock the mock-tauri module (component uses mockInvoke when isTauri() is false)
vi.mock('../mock-tauri/index', () => ({
  mockInvoke: vi.fn(),
  isTauri: () => false,
}))

import { mockInvoke } from '../mock-tauri/index'
const mockInvokeFn = vi.mocked(mockInvoke)

const SEARCH_INPUT_PLACEHOLDER = 'Search files'

type MockSearchResult = {
  title: string
  path: string
  snippet: string
  score: number
  metadata_type: string | null
}



const THREE_SEARCH_RESULTS: MockSearchResult[] = [
  { title: 'Result One', path: '/vault/essay/ai-apis.md', snippet: 'First result', score: 0.9, metadata_type: null },
  { title: 'Result Two', path: '/vault/event/retreat.md', snippet: 'Second result', score: 0.8, metadata_type: null },
  { title: 'Result Three', path: '/vault/topic/search.md', snippet: 'Third result', score: 0.7, metadata_type: null },
]

const API_SEARCH_RESULT: MockSearchResult = {
  title: 'How to Design AI-first APIs',
  path: '/vault/essay/ai-apis.md',
  snippet: 'Content',
  score: 0.9,
  metadata_type: null,
}

function renderSearchPanel({
  entries = MOCK_ENTRIES,
  onClose = vi.fn(),
  onSelectDocument = vi.fn(),
}: {
  entries?: FileEntry[]
  onClose?: () => void
  onSelectDocument?: (entry: FileEntry) => void
} = {}) {
  render(
    <SearchPanel open={true} documentRootPath="/vault" entries={entries} onSelectDocument={onSelectDocument} onClose={onClose} />,
  )
}

function mockSearchResults(results: MockSearchResult[], elapsed_ms = 20) {
  mockInvokeFn.mockResolvedValue({ results, elapsed_ms })
}

async function renderSearchWithResults({
  elapsedMs = 20,
  entries = THREE_RESULT_ENTRIES,
  results = THREE_SEARCH_RESULTS,
  query = 'test',
  visibleTitle = 'search.md',
  onSelectDocument = vi.fn(),
}: {
  elapsedMs?: number
  entries?: FileEntry[]
  results?: MockSearchResult[]
  query?: string
  visibleTitle?: string
  onSelectDocument?: (entry: FileEntry) => void
} = {}) {
  mockSearchResults(results, elapsedMs)
  renderSearchPanel({ entries, onSelectDocument })

  const input = screen.getByPlaceholderText(SEARCH_INPUT_PLACEHOLDER)
  fireEvent.change(input, { target: { value: query } })

  await waitFor(() => {
    expect(screen.getByText(visibleTitle)).toBeInTheDocument()
  })

  return { input, onSelectDocument }
}

async function renderSingleResultSearch({
  elapsedMs = 20,
  entries = MOCK_ENTRIES,
  query = 'api',
  result = API_SEARCH_RESULT,
  visibleTitle = 'ai-apis.md',
}: {
  elapsedMs?: number
  entries?: FileEntry[]
  query?: string
  result?: MockSearchResult
  visibleTitle?: string
} = {}) {
  return renderSearchWithResults({
    elapsedMs,
    entries,
    results: [result],
    query,
    visibleTitle,
  })
}

async function expectOnlySecondResultAfterArrowDown(
  pressArrowDown: (input: HTMLElement) => void,
) {
  const { input } = await renderSearchWithResults()

  await act(async () => pressArrowDown(input))

  await waitFor(() => {
    expectSelectedResult('retreat.md')
    expectUnselectedResult('search.md')
  })
}

function resultRow(title: string) {
  const row = screen.getByText(title).closest('[role="option"]')
  if (!row) throw new Error('Expected search result row')
  return row
}

function expectSelectedResult(title: string) {
  expect(resultRow(title).className).toContain('bg-accent')
}

function expectUnselectedResult(title: string) {
  expect(resultRow(title).className).not.toContain('bg-accent')
}

function dispatchKeyboardEvent(
  target: Element | Document,
  type: 'keydown' | 'keyup',
  key: string,
  options: { repeat?: boolean; timeStamp?: number } = {},
) {
  const event = new KeyboardEvent(type, {
    key,
    bubbles: true,
    cancelable: true,
    repeat: options.repeat,
  })
  if (options.timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: options.timeStamp })
  fireEvent(target, event)
}

describe('SearchPanel', () => {

  it.each(['Essay', 'Config'])('shows filename and content hits for %s without knowledge metadata', async (metadataType) => {
    mockSearchResults([{ path: MOCK_ENTRIES[0].path, title: 'Legacy title', snippet: 'Content hit', score: 1, metadata_type: metadataType }])
    const select = vi.fn()
    render(<SearchPanel open documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={select} onClose={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'hit' } })
    fireEvent.click(await screen.findByText('ai-apis.md'))
    expect(select).toHaveBeenCalledWith(MOCK_ENTRIES[0])
    expect(screen.queryByText('Essay')).not.toBeInTheDocument()
    expect(screen.getByRole('option')).toHaveTextContent('Content hit')
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders nothing when closed', () => {
    const { container } = render(
      <SearchPanel open={false} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )
    expect(container.childNodes).toHaveLength(0)
  })

  it('renders search input when open', () => {
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )
    expect(screen.getByPlaceholderText('Search files')).toBeInTheDocument()
  })

  it('shows empty state hint when no query', () => {
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )
    expect(screen.getByText('Search document contents')).toBeInTheDocument()
    expect(screen.getByText('Enter to open · Esc to close')).toBeInTheDocument()
  })

  it('has no keyword/semantic toggle', () => {
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )
    expect(screen.queryByText('Keyword')).not.toBeInTheDocument()
    expect(screen.queryByText('Semantic')).not.toBeInTheDocument()
  })

  it('calls onClose when clicking overlay', () => {
    const onClose = vi.fn()
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={onClose} />,
    )
    const overlay = screen.getByPlaceholderText('Search files').closest('.fixed')
    if (!overlay) throw new Error('Expected search overlay')
    fireEvent.click(overlay)
    expect(onClose).toHaveBeenCalled()
  })

  it('calls onClose on Escape key', () => {
    const onClose = vi.fn()
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={onClose} />,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('performs keyword search', async () => {
    mockInvokeFn.mockResolvedValue({
      results: [
        { title: 'How to Design AI-first APIs', path: '/vault/essay/ai-apis.md', snippet: '...designing APIs for AI...', score: 0.87, metadata_type: 'Essay' },
      ],
      elapsed_ms: 48,
    })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'api design' } })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('search_document_files', {
        documentRootPath: '/vault',
        query: 'api design',
        mode: 'keyword',
        limit: 20,
      })
    })

    await waitFor(() => {
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
    })
  })

  it('shows the indexed filename independently of legacy and backend titles', async () => {
    mockInvokeFn.mockResolvedValue({
      results: [
        { title: 'ai-apis', path: '/vault/essay/ai-apis.md', snippet: '...designing APIs...', score: 0.87, metadata_type: null },
      ],
      elapsed_ms: 12,
    })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'api' } })

    await waitFor(() => {
      // The filename contract is independent of metadata and backend titles.
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
      expect(screen.queryByText('ai-apis')).not.toBeInTheDocument()
    })
  })

  it('shows no results message when search returns empty', async () => {
    mockInvokeFn.mockResolvedValue({ results: [], elapsed_ms: 10 })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'xyznonexistent' } })

    await waitFor(() => {
      expect(screen.getByText('No results found')).toBeInTheDocument()
    })
  })

  it('navigates results with arrow keys', async () => {
    mockInvokeFn.mockResolvedValue({
      results: [
        { title: 'Result One', path: '/vault/essay/ai-apis.md', snippet: 'First result', score: 0.9, metadata_type: null },
        { title: 'Result Two', path: '/vault/event/retreat.md', snippet: 'Second result', score: 0.8, metadata_type: null },
      ],
      elapsed_ms: 20,
    })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'test' } })

    await waitFor(() => {
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
    })

    await act(async () => {
      fireEvent.keyDown(input, { key: 'ArrowDown' })
    })

    await waitFor(() => {
      const resultTwo = screen.getByText('retreat.md').closest('[class*="cursor-pointer"]')
      expect(resultTwo?.className).toContain('bg-accent')
    })
  })

  it('moves down one result when ArrowDown is pressed in the input', async () => {
    await expectOnlySecondResultAfterArrowDown((input) => fireEvent.keyDown(input, { key: 'ArrowDown' }))
  })

  it('ignores duplicate native ArrowDown keydown events for one press', async () => {
    await expectOnlySecondResultAfterArrowDown((input) => {
      fireEvent.keyDown(input, { key: 'ArrowDown' })
      dispatchKeyboardEvent(input, 'keydown', 'ArrowDown', { repeat: true })
    })
  })

  it('ignores a native ArrowDown duplicate bridged through an immediate keyup', async () => {
    const { input, onSelectDocument } = await renderSearchWithResults()

    await act(async () => {
      dispatchKeyboardEvent(input, 'keydown', 'ArrowDown')
      dispatchKeyboardEvent(input, 'keyup', 'ArrowDown')
      dispatchKeyboardEvent(input, 'keydown', 'ArrowDown')
      dispatchKeyboardEvent(input, 'keydown', 'Enter')
    })

    expect(onSelectDocument).toHaveBeenCalledWith(THREE_RESULT_ENTRIES[1])
  })

  it('allows a second ArrowDown press after the native duplicate window', async () => {
    const { input } = await renderSearchWithResults()

    await act(async () => {
      dispatchKeyboardEvent(input, 'keydown', 'ArrowDown')
      dispatchKeyboardEvent(input, 'keyup', 'ArrowDown')
      await new Promise(resolve => setTimeout(resolve, 520))
      dispatchKeyboardEvent(input, 'keydown', 'ArrowDown')
    })

    await waitFor(() => expectSelectedResult('search.md'))
  })

  it('keeps keyboard selection when a stationary mousemove lands on another row', async () => {
    const { input } = await renderSearchWithResults()

    await act(async () => {
      fireEvent.keyDown(input, { key: 'ArrowDown' })
    })
    fireEvent.mouseMove(resultRow('search.md'), { movementX: 0, movementY: 0 })

    await waitFor(() => {
      expectSelectedResult('retreat.md')
      expectUnselectedResult('search.md')
    })
  })

  it('still opens clicked search results', async () => {
    const { onSelectDocument } = await renderSearchWithResults()

    fireEvent.click(resultRow('search.md'))

    expect(onSelectDocument).toHaveBeenCalledWith(THREE_RESULT_ENTRIES[2])
  })

  it('selects result on Enter and calls onSelectNote', async () => {
    mockInvokeFn.mockResolvedValue({
      results: [
        { title: 'How to Design AI-first APIs', path: '/vault/essay/ai-apis.md', snippet: 'First', score: 0.9, metadata_type: null },
      ],
      elapsed_ms: 20,
    })

    const onSelectDocument = vi.fn()
    const onClose = vi.fn()
    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={onSelectDocument} onClose={onClose} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'api' } })

    await waitFor(() => {
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
    })

    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' })
    })

    await waitFor(() => {
      expect(onSelectDocument).toHaveBeenCalledWith(MOCK_ENTRIES[0])
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows result count and elapsed time', async () => {
    await renderSingleResultSearch({ elapsedMs: 123, query: 'test' })

    await waitFor(() => {
      expect(screen.getByText(/1 result/)).toBeInTheDocument()
      expect(screen.getByText(/123ms/)).toBeInTheDocument()
    })
  })

  it('does not show metadata type badges for file results', async () => {
    await renderSingleResultSearch()
    expect(screen.queryByText('Essay')).not.toBeInTheDocument()
    expect(screen.getByText('/vault/essay/ai-apis.md')).toBeInTheDocument()
  })

  it('searches each mounted folder and shows file paths without workspace badges', async () => {
    const personalWorkspace = {
      id: 'personal',
      label: 'Personal',
      alias: 'personal',
      path: '/personal',
      shortLabel: 'PE',
      color: 'blue',
      icon: null,
      available: true,
    }
    const teamWorkspace = {
      id: 'team',
      label: 'Team',
      alias: 'team',
      path: '/team',
      shortLabel: 'TE',
      color: 'green',
      icon: null,
      available: true,
    }
    const workspaceEntries = [
      { ...MOCK_ENTRIES[0], path: '/team/essay/ai-apis.md', workspace: teamWorkspace },
      { ...MOCK_ENTRIES[1], path: '/personal/event/retreat.md', workspace: personalWorkspace },
    ]
    mockSearchResults([{ ...API_SEARCH_RESULT, path: '/team/essay/ai-apis.md' }])

    render(
      <SearchPanel open={true} documentRootPath="/personal" entries={workspaceEntries} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'api' } })

    await waitFor(() => {
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
    })
    expect(screen.queryByText(/Team \//)).not.toBeInTheDocument()
    expect(screen.queryByTestId('search-result-workspace-badge')).not.toBeInTheDocument()
    expect(screen.getByText('/team/essay/ai-apis.md')).toBeInTheDocument()
    for (const documentRootPath of ['/team', '/personal']) {
      expect(mockInvokeFn).toHaveBeenCalledWith('search_document_files', {
        documentRootPath, query: 'api', mode: 'keyword', limit: 20,
      })
    }
  })

  it('shows the file path and content snippet instead of metadata subtitles', async () => {
    await renderSingleResultSearch()

    await waitFor(() => {
      expect(screen.getByText('/vault/essay/ai-apis.md')).toBeInTheDocument()
      expect(screen.getByText('Content')).toBeInTheDocument()
      expect(screen.queryByText(/1,247 words|3 links/)).not.toBeInTheDocument()
    })
  })

  it('preserves file-path presentation when the result snippet and outgoing links are empty', async () => {
    const noLinksEntries = MOCK_ENTRIES.map(e =>
      e.path === '/vault/essay/ai-apis.md' ? { ...e, outgoingLinks: [] } : e,
    )
    await renderSingleResultSearch({ entries: noLinksEntries, result: { ...API_SEARCH_RESULT, snippet: '' } })

    await waitFor(() => {
      expect(screen.getByText('/vault/essay/ai-apis.md')).toBeInTheDocument()
      expect(screen.queryByText(/links/)).not.toBeInTheDocument()
    })
  })

  it('shows loading spinner while searching', async () => {
    const resolvers: ((v: unknown) => void)[] = []
    mockInvokeFn.mockImplementation(
      () => new Promise(resolve => { resolvers.push(resolve) }),
    )

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'test' } })

    // Spinner appears when search starts (after debounce)
    await waitFor(() => {
      expect(screen.getByTestId('search-spinner')).toBeInTheDocument()
    })

    // Resolve keyword search
    resolvers[0]({
      results: [{ title: 'Result', path: '/vault/essay/ai-apis.md', snippet: '', score: 0.9, metadata_type: null }],
      elapsed_ms: 30,
    })

    // Spinner disappears after search completes and the filename is visible.
    await waitFor(() => {
      expect(screen.getByText('ai-apis.md')).toBeInTheDocument()
      expect(screen.queryByTestId('search-spinner')).not.toBeInTheDocument()
    })
  })

  it('discards stale results when query changes rapidly', async () => {
    mockInvokeFn.mockImplementation(async (_cmd: string, args?: Record<string, unknown>) => {
      const q = (args as Record<string, string>)?.query
      if (q === 'second') {
        return {
          results: [{ title: 'Second Result', path: '/vault/event/retreat.md', snippet: '', score: 0.9, metadata_type: null }],
          elapsed_ms: 30,
        }
      }
      return { results: [], elapsed_ms: 0 }
    })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    const input = screen.getByPlaceholderText('Search files')
    // Type first query, then immediately change to second (within debounce)
    fireEvent.change(input, { target: { value: 'first' } })
    fireEvent.change(input, { target: { value: 'second' } })

    // Only the second query result filename should appear.
    await waitFor(() => {
      expect(screen.getByText('retreat.md')).toBeInTheDocument()
    })
  })

  it('deduplicates results when backend returns same note twice', async () => {
    mockInvokeFn.mockResolvedValue({
      results: [
        { title: 'How to Design AI-first APIs', path: '/vault/essay/ai-apis.md', snippet: 'keyword hit', score: 0.7, metadata_type: 'Essay' },
        { title: 'Refactoring Retreat', path: '/vault/event/retreat.md', snippet: 'unique', score: 0.6, metadata_type: 'Event' },
        { title: 'How to Design AI-first APIs', path: '/vault/essay/ai-apis.md', snippet: 'duplicate hit', score: 0.9, metadata_type: 'Essay' },
      ],
      elapsed_ms: 48,
    })

    render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'api' } })

    await waitFor(() => {
      const titles = screen.getAllByText('ai-apis.md')
      expect(titles).toHaveLength(1) // deduped — not 2
    })

    await waitFor(() => {
      expect(screen.getByText(/2 results/)).toBeInTheDocument()
    })
  })

  it('cancels inflight searches when panel closes', async () => {
    const resolvers: ((v: unknown) => void)[] = []
    mockInvokeFn.mockImplementation(
      () => new Promise(resolve => { resolvers.push(resolve) }),
    )

    const { rerender } = render(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'slow query' } })

    // Wait for keyword search to start
    await waitFor(() => {
      expect(resolvers).toHaveLength(1)
    })

    // Close the panel while search is inflight
    rerender(
      <SearchPanel open={false} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    // Resolve the inflight keyword search — should be discarded (stale generation)
    resolvers[0]({
      results: [{ title: 'Stale Result', path: '/vault/essay/ai-apis.md', snippet: '', score: 0.9, metadata_type: null }],
      elapsed_ms: 30,
    })

    // Reopen panel
    rerender(
      <SearchPanel open={true} documentRootPath="/vault" entries={MOCK_ENTRIES} onSelectDocument={vi.fn()} onClose={vi.fn()} />,
    )

    // Should NOT show the stale result — panel was reset
    expect(screen.queryByText('Stale Result')).not.toBeInTheDocument()
    expect(screen.getByText('Search document contents')).toBeInTheDocument()
  })
})
