import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentList } from './DocumentList'
import { AppPreferencesProvider } from '../hooks/useAppPreferences'
import {
  allSelection,
  buildDocumentListProps,
  makeEntry,
  makeTypeDefinition,
  renderDocumentList,
  makeBookTypeEntries,
  searchDocumentList,
  renderBookDocumentList,
} from '../test-utils/documentListTestUtils'

vi.mock('../hooks/useTabManagement', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useTabManagement')>()
  return { ...actual, prefetchDocumentContent: vi.fn() }
})

describe('DocumentList property rendering', () => {
  it('opens columns by mouse while ignoring the retired event channel', async () => {
    renderBookDocumentList({ onUpdateAllDocumentsDocumentListProperties: vi.fn() })
    act(() => window.dispatchEvent(new CustomEvent('ink:open-document-list-properties', { detail: { scope: 'all' } })))
    expect(screen.queryByTestId('list-properties-popover')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Customize All Documents columns'))
    expect(await screen.findByTestId('list-properties-popover')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Search document-list properties' })).toBeInTheDocument()
  })

  it('ignores requests to open the retired Inbox column editor', () => {
    const onSave = vi.fn()
    renderBookDocumentList({ onUpdateAllDocumentsDocumentListProperties: onSave })
    act(() => window.dispatchEvent(new CustomEvent('ink:open-document-list-properties', { detail: { scope: 'inbox' } })))
    expect(screen.queryByTestId('list-properties-popover')).not.toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('shows the all-documents customize-columns action and falls back to type-defined chips', () => {
    renderBookDocumentList({
      entryOverrides: { properties: { Priority: 'High', Owner: 'Luca' } },
      allDocumentsDocumentListProperties: null,
    })

    expect(screen.getByTitle('Customize All Documents columns')).toBeInTheDocument()
    expect(screen.getByText('High')).toBeInTheDocument()
    expect(screen.queryByText('Luca')).not.toBeInTheDocument()
  })

  it('opens the all-documents column picker as a searchable combobox and saves new columns', async () => {
    const onUpdateAllDocumentsDocumentListProperties = vi.fn()
    const archivedOwnerEntry = makeEntry({
      path: '/vault/book-archive.md',
      filename: 'book-archive.md',
      title: 'Archived Book',
      isA: 'Book',
      archived: true,
      properties: { Owner: 'Luca' },
    })

    renderDocumentList({
      entries: [
        ...makeBookTypeEntries(['Priority'], { properties: { Priority: 'High' } }),
        archivedOwnerEntry,
      ],
      selection: allSelection,
      allDocumentsDocumentListProperties: null,
      onUpdateAllDocumentsDocumentListProperties,
    })

    act(() => {
      fireEvent.click(screen.getByTitle('Customize All Documents columns'))
    })

    expect(screen.getByTestId('list-properties-popover')).toBeInTheDocument()
    expect(screen.getByTestId('list-properties-popover')).toHaveClass('overflow-hidden')
    expect(screen.getByTestId('list-properties-scroll-area')).toBeInTheDocument()
    expect(screen.getByTestId('list-properties-scroll-area')).toHaveClass('overflow-y-auto')
    expect(screen.getByRole('checkbox', { name: 'Priority' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Owner' })).toBeInTheDocument()

    const combobox = screen.getByRole('combobox', { name: 'Search document-list properties' })
    await waitFor(() => expect(combobox).toHaveFocus())

    fireEvent.change(combobox, { target: { value: 'Owner' } })
    expect(screen.getByRole('checkbox', { name: 'Owner' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Priority' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Owner' }))
    expect(onUpdateAllDocumentsDocumentListProperties).toHaveBeenCalledWith(['Priority', 'Owner'])

    fireEvent.keyDown(combobox, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('list-properties-popover')).not.toBeInTheDocument())
  })

  it('renders configured status without a knowledge-type column editor', () => {
    renderDocumentList({
      entries: makeBookTypeEntries(['status'], { status: 'Active' }),
      selection: { kind: 'filter', filter: 'all' },
    })
    act(() => window.dispatchEvent(new CustomEvent('ink:open-document-list-properties', { detail: { scope: 'type' } })))
    expect(screen.queryByTestId('list-properties-popover')).not.toBeInTheDocument()
    expect(screen.getByTestId('property-chip-status-0')).toHaveTextContent('Active')
  })

  it('keeps ordinary configured properties visible without a knowledge-type editor', () => {
    renderDocumentList({
      entries: makeBookTypeEntries(['Owner'], { status: '', properties: { Owner: 'Luca' } }),
      selection: { kind: 'filter', filter: 'all' },
    })
    act(() => window.dispatchEvent(new CustomEvent('ink:open-document-list-properties', { detail: { scope: 'type' } })))
    expect(screen.queryByTestId('list-properties-popover')).not.toBeInTheDocument()
    expect(screen.getByText('Luca')).toBeInTheDocument()
  })

  it('renders status as a document-list chip when a type displays it', () => {
    renderDocumentList({
      entries: makeBookTypeEntries(['status'], { status: 'Active' }),
      selection: { kind: 'filter', filter: 'all' },
    })

    const chip = screen.getByTestId('property-chip-status-0')
    expect(chip).toHaveTextContent('• Active')
    expect(chip).toHaveStyle({ backgroundColor: 'var(--accent-green-light)', color: 'var(--accent-green)' })
  })

  it('auto-detects status-like property values in document-list chips', () => {
    renderDocumentList({
      entries: makeBookTypeEntries(['Phase'], { properties: { Phase: 'Draft' } }),
      selection: { kind: 'filter', filter: 'all' },
    })

    const chip = screen.getByTestId('property-chip-phase-0')
    expect(chip).toHaveTextContent('• Draft')
    expect(chip).toHaveStyle({ backgroundColor: 'var(--accent-yellow-light)', color: 'var(--accent-yellow)' })
  })

  it('formats date properties in document-list chips with the selected display format', async () => {
    const built = buildDocumentListProps({
      entries: makeBookTypeEntries(['Due'], { properties: { Due: '2026-05-11' } }),
      selection: { kind: 'filter', filter: 'all' },
    })
    render(
      <AppPreferencesProvider dateDisplayFormat="european">
        <DocumentList {...built.props} />
      </AppPreferencesProvider>,
    )

    expect(screen.getByTestId('property-chip-due-0')).toHaveTextContent('11/5/2026')

    await searchDocumentList('11/5/2026')
    expect(screen.getByText('Book Note')).toBeInTheDocument()
  })

  it('keeps unknown status values on neutral document-list chip styling', () => {
    renderDocumentList({
      entries: makeBookTypeEntries(['status'], { status: 'Needs Review' }),
      selection: { kind: 'filter', filter: 'all' },
    })

    const chip = screen.getByTestId('property-chip-status-0')
    expect(chip).toHaveTextContent('• Needs Review')
    expect(chip.getAttribute('style')).toBeNull()
  })

  it('Cmd+clicks relationship chips through the document list without triggering the row click', async () => {
    const projectType = makeTypeDefinition('Project')
    const taskType = makeTypeDefinition('Task', ['Belongs to'])
    const projectEntry = makeEntry({
      path: '/vault/project/build-app.md',
      filename: 'build-app.md',
      title: 'Build App',
      isA: 'Project',
      createdAt: 1700000000,
    })
    const taskEntry = makeEntry({
      path: '/vault/task/write-tests.md',
      filename: 'write-tests.md',
      title: 'Write tests',
      isA: 'Task',
      relationships: { 'Belongs to': ['[[project/build-app]]'] },
      createdAt: 1700000001,
    })

    const { onReplaceActiveTab } = renderDocumentList({
      entries: [projectType, taskType, projectEntry, taskEntry],
      selection: { kind: 'filter', filter: 'all' },
    })

    const chip = screen.getByTestId('property-chip-belongs-to-0')

    fireEvent.click(chip)
    expect(onReplaceActiveTab).not.toHaveBeenCalled()

    fireEvent.click(chip, { metaKey: true })
    await waitFor(() => {
      expect(onReplaceActiveTab).toHaveBeenCalledWith(projectEntry)
    })
  })
})
