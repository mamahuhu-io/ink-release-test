import { loadLocale } from '../lib/i18n'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QuickOpenPalette } from './QuickOpenPalette'
import type { FileEntry } from '../types'

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/vault/note/test.md',
  filename: 'test.md',
  title: 'Test Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: 'Active',
  owner: null,
  cadence: null,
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
  template: null, sort: null,
  outgoingLinks: [],
  ...overrides,
})

const entries: FileEntry[] = [
  makeEntry({ path: '/vault/note/alpha.md', filename: 'alpha.md', title: 'Alpha Project', isA: 'Project', modifiedAt: 1700000003 }),
  makeEntry({ path: '/vault/note/beta.md', filename: 'beta.md', title: 'Beta Notes', isA: 'Note', modifiedAt: 1700000002 }),
  makeEntry({ path: '/vault/note/gamma.md', filename: 'gamma.md', title: 'Gamma Experiment', isA: 'Experiment', modifiedAt: 1700000001 }),
]

// jsdom doesn't implement scrollIntoView
Element.prototype.scrollIntoView = vi.fn()

describe('QuickOpenPalette', () => {
  it.each([['en', 'No matching files'], ['zh-CN', '未找到匹配文件']] as const)('localizes empty file search in %s', async (locale, label) => {
    await loadLocale(locale)
    render(<QuickOpenPalette open entries={[]} locale={locale} onSelect={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText(locale === 'en' ? 'Search files' : '搜索文件'), { target: { value: 'missing-file' } })
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  const onSelect = vi.fn()
  const onClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('presents document filenames without legacy type badges', () => {
    const entry = makeEntry({ filename: 'draft.md', title: 'Legacy title', isA: 'Project' })
    render(<QuickOpenPalette open entries={[entry]} onSelect={onSelect} onClose={onClose} />)
    fireEvent.click(screen.getByText('draft.md'))
    expect(onSelect).toHaveBeenCalledWith(entry)
    expect(screen.queryByText('Project')).not.toBeInTheDocument()
    expect(screen.queryByText('Legacy title')).not.toBeInTheDocument()
  })

  it('renders nothing when closed', () => {
    const { container } = render(
      <QuickOpenPalette open={false} entries={entries} onSelect={onSelect} onClose={onClose} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('shows search input when open', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    expect(screen.getByPlaceholderText('Search files')).toBeInTheDocument()
  })

  it('shows entries sorted by most recently modified when no query', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    const items = screen.getAllByText(/alpha|beta|gamma/)
    expect(items[0].textContent).toBe('alpha.md')
    expect(items[1].textContent).toBe('beta.md')
  })

  it('filters entries by fuzzy search', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'alpha' } })

    expect(screen.getByText('alpha.md')).toBeInTheDocument()
    expect(screen.queryByText('beta.md')).not.toBeInTheDocument()
  })

  it('shows "No matching files" when query has no results', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    const input = screen.getByPlaceholderText('Search files')
    fireEvent.change(input, { target: { value: 'zzzzzzz' } })

    expect(screen.getByText('No matching files')).toBeInTheDocument()
  })

  it('creates a note from an unmatched query when pressing Enter', async () => {
    const onCreateDocument = vi.fn()
    render(
      <QuickOpenPalette
        open={true}
        entries={entries}
        onSelect={onSelect}
        onCreateDocument={onCreateDocument}
        onClose={onClose}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'New Research Brief' } })

    expect(screen.getByText('Create document "New Research Brief"')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Enter' })

    await waitFor(() => {
      expect(onCreateDocument).toHaveBeenCalledWith('New Research Brief')
    })
    expect(onSelect).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('keeps the palette open when unmatched note creation is rejected', async () => {
    const onCreateDocument = vi.fn().mockResolvedValue(false)
    render(
      <QuickOpenPalette
        open={true}
        entries={entries}
        onSelect={onSelect}
        onCreateDocument={onCreateDocument}
        onClose={onClose}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search files'), { target: { value: 'Externally Created Note' } })
    fireEvent.keyDown(window, { key: 'Enter' })

    await waitFor(() => {
      expect(onCreateDocument).toHaveBeenCalledWith('Externally Created Note')
    })
    expect(onSelect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not show metadata type badges for file results', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    expect(screen.queryByText('Project')).not.toBeInTheDocument()
    expect(screen.queryByText('Experiment')).not.toBeInTheDocument()
  })

  it('calls onSelect and onClose when clicking an entry', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    fireEvent.click(screen.getByText('beta.md'))

    expect(onSelect).toHaveBeenCalledWith(entries[1])
    expect(onClose).toHaveBeenCalled()
  })

  it('calls onClose when pressing Escape', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('navigates with arrow keys and selects with Enter', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    // Move down one
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    // Select with Enter
    fireEvent.keyDown(window, { key: 'Enter' })

    // Should select the second entry (index 1)
    expect(onSelect).toHaveBeenCalledWith(entries[1])
    expect(onClose).toHaveBeenCalled()
  })

  it('keeps keyboard selection stable when the mouse is already over a result', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 10,
      screenX: 10,
      screenY: 10,
    })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledWith(entries[1])
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('lets mouse movement take over after the cursor position actually changes', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 10,
      screenX: 10,
      screenY: 10,
    })
    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 11,
      screenX: 10,
      screenY: 11,
    })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledWith(entries[2])
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('ignores stationary mouse hover again after keyboard navigation changes selection', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 10,
      screenX: 10,
      screenY: 10,
    })
    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 11,
      screenX: 10,
      screenY: 11,
    })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.mouseMove(screen.getByText('gamma.md'), {
      clientX: 10,
      clientY: 11,
      screenX: 10,
      screenY: 11,
    })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(onSelect).toHaveBeenCalledWith(entries[1])
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('does not go below the last item with ArrowDown', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    // Press down many times
    for (let i = 0; i < 10; i++) {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    }
    fireEvent.keyDown(window, { key: 'Enter' })

    // Should select last entry
    expect(onSelect).toHaveBeenCalledWith(entries[2])
  })

  it('does not go above first item with ArrowUp', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'Enter' })

    // Should still select first entry
    expect(onSelect).toHaveBeenCalledWith(entries[0])
  })

  it('calls onClose when clicking the backdrop', () => {
    render(<QuickOpenPalette open={true} entries={entries} onSelect={onSelect} onClose={onClose} />)

    // Click the backdrop (outermost div)
    const backdrop = screen.getByPlaceholderText('Search files').closest('.fixed')
    if (!backdrop) throw new Error('Expected quick open backdrop')
    fireEvent.click(backdrop)

    expect(onClose).toHaveBeenCalled()
  })
})
