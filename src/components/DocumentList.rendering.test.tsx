import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import {
  mockEntries,
  renderDocumentList,
  renderBookDocumentList,
} from '../test-utils/documentListTestUtils'

vi.mock('../hooks/useTabManagement', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useTabManagement')>()
  return { ...actual, prefetchDocumentContent: vi.fn() }
})

const MAC_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 Safari/605.1.15'
const WINDOWS_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36'

function withUserAgent<T>(userAgent: string, callback: () => T): T {
  const originalUserAgent = navigator.userAgent
  Object.defineProperty(window.navigator, 'userAgent', { value: userAgent, configurable: true })
  try {
    return callback()
  } finally {
    Object.defineProperty(window.navigator, 'userAgent', { value: originalUserAgent, configurable: true })
  }
}

describe('DocumentList rendering', () => {
  it.each([
    { locale: 'en' as const, files: 'Files', search: 'Search files', create: 'New document' },
    { locale: 'zh-CN' as const, files: '文件', search: '搜索文件', create: '新建文档' },
  ])('uses document labels and preserves header actions in $locale', async ({ locale, files, search, create }) => {
    await loadLocale(locale)
    const actions = renderDocumentList({ locale })
    expect(screen.getByRole('listbox', { name: files })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: search }))
    expect(screen.getByPlaceholderText(search)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: create }))
    expect(actions.onCreateDocument).toHaveBeenCalledTimes(1)
  })

  it('shows an empty state when there are no entries', () => {
    renderDocumentList({ entries: [] })
    expect(screen.getByText('No documents found')).toBeInTheDocument()
  })

  it('renders all entries in the all-notes view', () => {
    renderDocumentList()
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.getByText('Matteo Cellini')).toBeInTheDocument()
  })

  it('creates an untyped note from all notes', () => {
    const { onCreateDocument } = renderDocumentList()
    fireEvent.click(screen.getByTitle('New document'))
    expect(onCreateDocument).toHaveBeenCalledWith({ creationPath: 'document_list' })
  })

  it('shows the active folder name and creates notes inside that folder', () => {
    const { onCreateDocument } = renderDocumentList({
      selection: {
        kind: 'folder',
        path: 'Projects/2026 Planning',
        rootPath: '/Users/example/Ink',
      },
    })

    expect(screen.getByRole('heading', { name: '2026 Planning' })).toBeInTheDocument()

    fireEvent.click(screen.getByTitle('New document'))

    expect(onCreateDocument).toHaveBeenCalledWith({
      creationPath: 'folder_header',
      folderPath: 'Projects/2026 Planning',
      documentRootPath: '/Users/example/Ink',
    })
  })

  it('sorts entries by last modified descending by default', () => {
    renderDocumentList({
      entries: [
        { ...mockEntries[0], modifiedAt: 1000, title: 'Oldest' },
        { ...mockEntries[1], modifiedAt: 3000, title: 'Newest', path: '/p2' },
        { ...mockEntries[2], modifiedAt: 2000, title: 'Middle', path: '/p3' },
      ],
    })

    const titles = screen.getAllByText(/Oldest|Newest|Middle/).map((element) => element.textContent)
    expect(titles).toEqual(['Newest', 'Middle', 'Oldest'])
  })

  it('hides standalone status badges inside note rows', () => {
    renderDocumentList()
    expect(screen.queryByText('Active')).not.toBeInTheDocument()
  })

  it('shows search and create actions in the header instead of a count badge', () => {
    renderDocumentList()
    expect(screen.getByTitle('Search files')).toBeInTheDocument()
    expect(screen.getByTitle('New document')).toBeInTheDocument()
  })

  it('uses breadcrumbs-like button styling for document-list header actions', () => {
    renderBookDocumentList({
      entryOverrides: { properties: { Priority: 'High' } },
      selection: { kind: 'filter', filter: 'all' },
      allDocumentsDocumentListProperties: null,
    })

    const buttons = [
      screen.getByTitle('Search files'),
      screen.getByTitle('Customize All Documents columns'),
      screen.getByTitle('New document'),
    ]

    for (const button of buttons) {
      expect(button).toHaveAttribute('data-variant', 'ghost')
      expect(button).toHaveClass(
        '!h-auto',
        '!w-auto',
        '!min-w-0',
        '!rounded-none',
        '!p-0',
        '!text-muted-foreground',
        'hover:!bg-transparent',
        'hover:!text-foreground',
      )
      expect(button).not.toHaveAttribute('tabindex', '-1')
    }
  })
})

describe('DocumentList click behavior', () => {
  it('opens the current tab on a regular click', () => {
    const { onReplaceActiveTab } = renderDocumentList()
    fireEvent.click(screen.getByText('Build Ink App'))
    expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[0])
  })

  it('opens the document on Cmd+Click', async () => {
    const { onReplaceActiveTab } = renderDocumentList()
    fireEvent.click(screen.getByText('Build Ink App'), { metaKey: true })
    await waitFor(() => {
      expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[0])
    })
  })

  it('opens the document on Ctrl+Click', async () => {
    const { onReplaceActiveTab } = renderDocumentList()
    fireEvent.click(screen.getByText('Build Ink App'), { ctrlKey: true })
    await waitFor(() => {
      expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[0])
    })
  })
})

describe('DocumentList traffic-light padding', () => {
  it('adds left padding for macOS traffic lights when the sidebar is collapsed', () => {
    withUserAgent(MAC_USER_AGENT, () => {
      const { container } = renderDocumentList({ sidebarCollapsed: true })
      const header = container.querySelector<HTMLElement>('.h-\\[52px\\]')
      expect(header?.style.paddingLeft).toBe('var(--ink-macos-traffic-light-padding, 90px)')
    })
  })

  it('does not add macOS traffic-light padding on Windows when the sidebar is collapsed', () => {
    withUserAgent(WINDOWS_USER_AGENT, () => {
      const { container } = renderDocumentList({ sidebarCollapsed: true })
      const header = container.querySelector<HTMLElement>('.h-\\[52px\\]')
      expect(header?.style.paddingLeft).toBe('')
    })
  })

  it('does not add extra left padding when the sidebar is expanded', () => {
    withUserAgent(MAC_USER_AGENT, () => {
      const { container } = renderDocumentList({ sidebarCollapsed: false })
      const header = container.querySelector<HTMLElement>('.h-\\[52px\\]')
      expect(header?.style.paddingLeft).toBe('')
    })
  })

  it('defaults to no extra padding when sidebarCollapsed is omitted', () => {
    const { container } = renderDocumentList()
    const header = container.querySelector<HTMLElement>('.h-\\[52px\\]')
    expect(header?.style.paddingLeft).toBe('')
  })
})
