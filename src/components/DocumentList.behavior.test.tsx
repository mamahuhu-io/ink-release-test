import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentList } from './DocumentList'
import { makeEntry, makeIndexedEntry, mockEntries, renderDocumentList } from '../test-utils/documentListTestUtils'
import type { DocumentStatus } from '../types'

describe('DocumentList status indicators', () => {
  it('shows a modified indicator for modified notes', () => {
    const getDocumentStatus = (path: string) => path === mockEntries[0].path ? 'modified' as const : 'clean' as const
    renderDocumentList({ getDocumentStatus })

    const indicators = screen.getAllByTestId('modified-indicator')
    expect(indicators).toHaveLength(1)
    const documentRow = indicators[0].closest('[data-document-path]')
    expect(documentRow).toHaveTextContent('Build Ink App')
  })

  it('does not show indicators when everything is clean', () => {
    renderDocumentList({ getDocumentStatus: () => 'clean' as const })
    expect(screen.queryByTestId('modified-indicator')).not.toBeInTheDocument()
    expect(screen.queryByTestId('new-indicator')).not.toBeInTheDocument()
  })

  it('shows multiple modified indicators when multiple notes are dirty', () => {
    const modifiedPaths = new Set([mockEntries[0].path, mockEntries[1].path])
    const getDocumentStatus = (path: string) => modifiedPaths.has(path) ? 'modified' as const : 'clean' as const

    renderDocumentList({ getDocumentStatus })
    expect(screen.getAllByTestId('modified-indicator')).toHaveLength(2)
  })

  it('does not show indicators when getNoteStatus is undefined', () => {
    renderDocumentList()
    expect(screen.queryByTestId('modified-indicator')).not.toBeInTheDocument()
    expect(screen.queryByTestId('new-indicator')).not.toBeInTheDocument()
  })

  it('shows the green new indicator for new notes', () => {
    const getDocumentStatus = (path: string) => path === mockEntries[0].path ? 'new' as const : 'clean' as const
    renderDocumentList({ getDocumentStatus })
    expect(screen.getAllByTestId('new-indicator')).toHaveLength(1)
    expect(screen.queryByTestId('modified-indicator')).not.toBeInTheDocument()
  })

  it('keeps the green indicator steady while a new note is edited and saved', () => {
    const targetPath = mockEntries[0].path
    const getDocumentStatus = (documentStatus: DocumentStatus) => (path: string) => path === targetPath ? documentStatus : 'clean'
    const { props, rerender } = renderDocumentList({ getDocumentStatus: getDocumentStatus('new') })
    const rerenderWithStatus = (nextStatus: DocumentStatus) => {
      rerender(<DocumentList {...props} getDocumentStatus={getDocumentStatus(nextStatus)} />)
    }
    const expectSteadyIndicator = (testId: string) => {
      const indicator = screen.getByTestId(testId)
      expect(indicator).not.toHaveClass('tab-status-pulse')
    }

    expectSteadyIndicator('new-indicator')
    rerenderWithStatus('unsaved')
    expectSteadyIndicator('unsaved-indicator')
    rerenderWithStatus('pendingSave')
    expectSteadyIndicator('pending-save-indicator')
    rerenderWithStatus('new')
    expectSteadyIndicator('new-indicator')
  })
})

describe('DocumentList virtualized datasets', () => {
  it('renders 9000 entries without crashing', { timeout: 30000 }, () => {
    const largeDataset = Array.from({ length: 9000 }, (_, index) => makeIndexedEntry(index))
    const { container } = renderDocumentList({ entries: largeDataset })
    expect(container.querySelector('[data-testid="virtuoso-mock"]')).toBeInTheDocument()
  })

  it('renders both ends of a large dataset through the Virtuoso mock', () => {
    const largeDataset = Array.from({ length: 500 }, (_, index) => makeIndexedEntry(index))
    renderDocumentList({ entries: largeDataset })
    expect(screen.getByText('Note 0')).toBeInTheDocument()
    expect(screen.getByText('Note 499')).toBeInTheDocument()
  })

  it('filters large datasets by search query when a candidate has no title', { timeout: 15000 }, async () => {
    vi.useFakeTimers()
    try {
      const entries = [
        makeIndexedEntry(0, { title: 'Alpha Strategy' }),
        makeIndexedEntry(1, {
          filename: 'missing-title.md',
          path: '/vault/note/missing-title.md',
          snippet: 'A partially migrated note with missing title metadata.',
          title: null as unknown as string,
        }),
        ...Array.from({ length: 298 }, (_, index) => makeIndexedEntry(index + 2, { title: `Filler Note ${index + 1}` })),
        makeIndexedEntry(300, { title: 'Beta Strategy' }),
      ]

      renderDocumentList({ entries })
      fireEvent.click(screen.getByTitle('Search files'))
      fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'Strategy' } })

      await act(async () => {
        vi.advanceTimersByTime(200)
      })

      vi.useRealTimers()

      await waitFor(() => {
        expect(screen.getByText('Alpha Strategy')).toBeInTheDocument()
        expect(screen.getByText('Beta Strategy')).toBeInTheDocument()
        expect(screen.queryByText('Filler Note 1')).not.toBeInTheDocument()
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('sorts large datasets correctly', () => {
    const entries = [
      makeIndexedEntry(0, { title: 'Zebra', modifiedAt: 1000 }),
      makeIndexedEntry(1, { title: 'Alpha', modifiedAt: 3000 }),
      ...Array.from({ length: 100 }, (_, index) => makeIndexedEntry(index + 2, { title: `Mid ${index}`, modifiedAt: 2000 - index })),
    ]

    renderDocumentList({ entries })
    expect(screen.getAllByText(/^Alpha$|^Zebra$/)[0].textContent).toBe('Alpha')
  })

  it('re-sorts when an entry modifiedAt changes', () => {
    const entries = [
      makeEntry({ path: '/a.md', title: 'Alpha', modifiedAt: 1000 }),
      makeEntry({ path: '/b.md', title: 'Beta', modifiedAt: 3000 }),
    ]

    const { rerender, props } = renderDocumentList({ entries })
    expect(screen.getAllByText(/^Alpha$|^Beta$/)[0].textContent).toBe('Beta')

    rerender(
      <DocumentList
        {...props}
        entries={[
          { ...entries[0], modifiedAt: 4000 },
          entries[1],
        ]}
      />,
    )

    expect(screen.getAllByText(/^Alpha$|^Beta$/)[0].textContent).toBe('Alpha')
  })

  it('keeps folder scope in a large mixed dataset independently of virtualization', () => {
    const entries = [
      ...Array.from({ length: 100 }, (_, index) => makeIndexedEntry(index, { path: `/docs/projects/p${index}.md`, title: `Project ${index}` })),
      ...Array.from({ length: 200 }, (_, index) => makeIndexedEntry(100 + index, { path: `/docs/notes/n${index}.md`, title: `Document ${index}` })),
    ]
    const visibleDocumentsRef = { current: [] as typeof entries }
    renderDocumentList({ entries, selection: { kind: 'folder', path: 'projects', rootPath: '/docs' }, visibleDocumentsRef })
    expect(visibleDocumentsRef.current).toHaveLength(100)
    expect(visibleDocumentsRef.current.every((entry) => entry.path.startsWith('/docs/projects/'))).toBe(true)
    expect(screen.getByText('Project 0')).toBeInTheDocument()
  })

  it('keeps selection highlighting in virtualized lists', () => {
    const entries = Array.from({ length: 100 }, (_, index) => makeIndexedEntry(index))
    renderDocumentList({ entries, selectedDocument: entries[5] })
    expect(screen.getByText('Note 5')).toBeInTheDocument()
  })

  it('keeps click behavior working on virtualized items', () => {
    const entries = Array.from({ length: 100 }, (_, index) => makeIndexedEntry(index))
    const { onReplaceActiveTab } = renderDocumentList({ entries })
    fireEvent.click(screen.getByText('Note 50'))
    expect(onReplaceActiveTab).toHaveBeenCalledWith(entries[50])
  })
})

describe('DocumentList multi-select', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function selectTwoDocuments(extraProps: Record<string, unknown> = {}) {
    renderDocumentList(extraProps)
    fireEvent.click(screen.getByText('Build Ink App'))
    fireEvent.click(screen.getByText('Facebook Ads Strategy'), { shiftKey: true })
  }

  it('selects a range on Shift+Click', () => {
    selectTwoDocuments()
    expect(screen.getAllByTestId('multi-selected-item').length).toBeGreaterThanOrEqual(2)
  })

  it('clears multi-select and opens the note on regular click', () => {
    const { onReplaceActiveTab } = renderDocumentList()
    fireEvent.click(screen.getByText('Build Ink App'))
    fireEvent.click(screen.getByText('Facebook Ads Strategy'), { shiftKey: true })
    fireEvent.click(screen.getByText('Matteo Cellini'))

    expect(screen.queryByTestId('multi-selected-item')).not.toBeInTheDocument()
    expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[2])
  })

  it('clears multi-select and opens the document on Cmd+Click', async () => {
    const { onReplaceActiveTab } = renderDocumentList()
    fireEvent.click(screen.getByText('Build Ink App'))
    fireEvent.click(screen.getByText('Facebook Ads Strategy'), { shiftKey: true })
    fireEvent.click(screen.getByText('Matteo Cellini'), { metaKey: true })

    expect(screen.queryByTestId('multi-selected-item')).not.toBeInTheDocument()
    await waitFor(() => {
      expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[2])
    })
  })

  it('shows the bulk action bar with the selected count', () => {
    selectTwoDocuments()
    expect(screen.getByTestId('bulk-action-bar')).toBeInTheDocument()
    expect(screen.getByText('2 selected')).toBeInTheDocument()
  })

  it.each([
    { label: 'deletes via button', prop: 'onBulkDeletePermanently', trigger: () => fireEvent.click(screen.getByTestId('bulk-delete-btn')) },
    { label: 'deletes via Cmd+Backspace', prop: 'onBulkDeletePermanently', trigger: () => fireEvent.keyDown(window, { key: 'Backspace', metaKey: true }) },
    { label: 'deletes via Cmd+Delete', prop: 'onBulkDeletePermanently', trigger: () => fireEvent.keyDown(window, { key: 'Delete', metaKey: true }) },
  ])('bulk-select $label and clears the selection', ({ prop, trigger }) => {
    const handler = vi.fn()
    selectTwoDocuments({ [prop]: handler })
    trigger()
    expect(handler).toHaveBeenCalledWith([mockEntries[0].path, mockEntries[1].path])
    expect(screen.queryByTestId('bulk-action-bar')).not.toBeInTheDocument()
  })

  it('does not handle the retired organize shortcut or expose state buttons', () => {
    selectTwoDocuments()
    const event = new KeyboardEvent('keydown', { key: 'e', metaKey: true, cancelable: true, bubbles: true })
    fireEvent(window, event)
    expect(event.defaultPrevented).toBe(false)
    expect(screen.queryByTestId('bulk-organize-btn')).not.toBeInTheDocument()
    expect(screen.queryByTestId('bulk-archive-btn')).not.toBeInTheDocument()
    expect(screen.getByText('2 selected')).toBeInTheDocument()
  })

  it('clears the selection from the bulk action bar', () => {
    selectTwoDocuments()
    fireEvent.click(screen.getByTestId('bulk-clear-btn'))
    expect(screen.queryByTestId('bulk-action-bar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('multi-selected-item')).not.toBeInTheDocument()
  })

  it('does not show a bulk action bar when nothing is selected', () => {
    renderDocumentList()
    expect(screen.queryByTestId('bulk-action-bar')).not.toBeInTheDocument()
  })
})
