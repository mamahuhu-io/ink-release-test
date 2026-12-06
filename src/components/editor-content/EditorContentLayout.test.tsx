import { createRef } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EditorContentLayout } from './EditorContentLayout'

vi.mock('../document-chrome/DocumentEditorToolbar', () => ({
  DocumentEditorToolbar: ({ model }: { model: { activeTab?: { content: string }; documentWidth?: string } }) => (
    <div data-testid="document-actions" data-content={model.activeTab?.content} data-document-width={model.documentWidth} />
  ),
}))


vi.mock('../ConflictDocumentBanner', () => ({
  ConflictDocumentBanner: () => <div data-testid="conflict-banner" />,
}))

vi.mock('../RawEditorView', () => ({
  RawEditorView: () => <div data-testid="raw-editor-view" />,
}))

vi.mock('../HtmlFilePreview', () => ({
  HtmlFilePreview: ({ content, path }: { content: string; path: string }) => (
    <div data-testid="html-file-preview" data-content={content} data-path={path} />
  ),
}))

vi.mock('../SheetEditor', () => ({
  SheetEditor: ({
    content,
    flushContentRef,
    path,
  }: {
    content: string
    flushContentRef?: React.MutableRefObject<((path: string) => void) | null>
    path: string
  }) => (
    <div
      data-testid="sheet-editor"
      data-content={content}
      data-has-flush-ref={String(Boolean(flushContentRef))}
      data-path={path}
    />
  ),
}))

vi.mock('../SingleEditorView', () => ({
  SingleEditorView: () => <div data-testid="single-editor-view" />,
}))

vi.mock('../DiffView', () => ({
  DiffView: () => <div data-testid="diff-view" />,
}))

function createDefaultActiveTab() {
  return {
    entry: {
      path: '/vault/project/demo.md',
      filename: 'demo.md',
      title: 'Demo Note',
    },
    content: 'Body',
  }
}

function createModel(overrides: Record<string, unknown> = {}) {
  return {
    activeTab: createDefaultActiveTab(),
    isLoadingNewTab: false,
    entries: [],
    editor: {},
    diffMode: false,
    diffContent: null,
    diffLoading: false,
    richEditorContentReady: true,
    onToggleDiff: vi.fn(),
    effectiveRawMode: false,
    onToggleRaw: vi.fn(),
    onRawContentChange: vi.fn(),
    onSave: vi.fn(),
    showEditor: true,
    path: '/vault/project/demo.md',
    isConflicted: false,
    onKeepMine: vi.fn(),
    onKeepTheirs: vi.fn(),
    breadcrumbBarRef: createRef<HTMLDivElement>(),
    wordCount: 12,
    documentRootPath: '/vault',
    cssVars: {},
    onNavigateWikilink: vi.fn(),
    onEditorChange: vi.fn(),
    isDeletedPreview: false,
    isHtmlPreview: false,
    rawLatestContentRef: { current: null },
    documentWidth: 'normal',
    onToggleDocumentWidth: vi.fn(),
    forceRawMode: false,
    showAIChat: false,
    onToggleAIChat: vi.fn(),
    inspectorCollapsed: true,
    onToggleInspector: vi.fn(),
    showDiffToggle: false,
    onDeleteDocument: vi.fn(),
    ...overrides,
  } as never
}

describe('EditorContentLayout', () => {
  it('hides document content while loading and restores it when loading completes', () => {
    const { rerender } = render(<EditorContentLayout {...createModel({ isDocumentContentLoading: true })} />)
    expect(screen.queryByTestId('single-editor-view')).not.toBeInTheDocument()

    rerender(<EditorContentLayout {...createModel({ isDocumentContentLoading: false })} />)
    expect(screen.getByTestId('single-editor-view')).toBeInTheDocument()
  })

  it('never renders the legacy title section', () => {
    const { container } = render(<EditorContentLayout {...createModel()} />)

    expect(container.querySelector('.title-section')).toBeNull()
    expect(screen.queryByTestId('title-field-input')).not.toBeInTheDocument()
    expect(screen.getByTestId('single-editor-view')).toBeInTheDocument()
  })

  it('does not show stale editor chrome while switching tabs', () => {
    const { container } = render(
      <EditorContentLayout
        {...createModel({
          activeTab: null,
          isLoadingNewTab: true,
        })}
      />,
    )

    expect(container.querySelector('.animate-pulse')).toBeNull()
    expect(screen.queryByTestId('single-editor-view')).not.toBeInTheDocument()
    expect(screen.queryByTestId('title-field-input')).not.toBeInTheDocument()
  })

  it('keeps stale rich-editor content hidden until the selected note swap is applied', () => {
    const { container } = render(
      <EditorContentLayout
        {...createModel({
          richEditorContentReady: false,
          activeTab: {
            entry: {
              path: '/vault/project/new-note.md',
              filename: 'new-note.md',
              title: 'New Note',
            },
            content: '# New Note',
          },
        })}
      />,
    )

    expect(screen.queryByTestId('single-editor-view')).not.toBeInTheDocument()
    expect(container.querySelector('.animate-pulse')).toBeNull()
    expect(screen.getByTestId('document-actions')).toHaveAttribute('data-content', '# New Note')
  })

  it('marks the editor content root and actions with the note width mode', () => {
    const { container } = render(<EditorContentLayout {...createModel({ documentWidth: 'wide' })} />)

    expect(container.firstElementChild).toHaveClass('editor-content-width--wide')
    expect(screen.getByTestId('document-actions')).toHaveAttribute("data-document-width", 'wide')
  })

  it('passes the active note content into the document actions', () => {
    render(<EditorContentLayout {...createModel({
      activeTab: {
        entry: {
          path: '/vault/project/ref-570.md',
          filename: 'ref-570.md',
          title: 'Reference Planning Notes',
        },
        content: '---\ntitle: Reference Planning Notes\n---\n\nBody',
      },
    })} />)

    expect(screen.getByTestId('document-actions')).toHaveAttribute(
      'data-content',
      '---\ntitle: Reference Planning Notes\n---\n\nBody',
    )
  })

  it('keeps raw mode out of the rich-editor content wrapper', () => {
    render(<EditorContentLayout {...createModel({
      effectiveRawMode: true,
      showEditor: false,
      documentWidth: 'normal',
    })} />)

    const rawEditor = screen.getByTestId('raw-editor-view')
    const findScope = rawEditor.closest('[data-editor-find-scope="true"]')

    expect(findScope).toHaveClass('editor-scroll-area')
    expect(rawEditor.closest('.editor-content-wrapper')).toBeNull()
  })

  it('renders HTML files in the editor pane without mounting the rich editor', () => {
    const statusHtmlFixtures = ['<h1>Status</h1>'] as const
    render(<EditorContentLayout {...createModel({
      isHtmlPreview: true,
      richEditorContentReady: false,
      activeTab: {
        entry: {
          path: '/vault/reports/status.html',
          filename: 'status.html',
          title: 'Status',
          fileKind: 'text',
        },
        content: statusHtmlFixtures.join(''),
      },
    })} />)

    expect(screen.getByTestId('html-file-preview')).toHaveAttribute('data-path', '/vault/reports/status.html')
    expect(screen.getByTestId('html-file-preview')).toHaveAttribute('data-content', statusHtmlFixtures.join(''))
    expect(screen.queryByTestId('single-editor-view')).not.toBeInTheDocument()
    expect(screen.queryByTestId('raw-editor-view')).not.toBeInTheDocument()
  })

  it('routes sheet notes to the sheet editor without the rich-editor wrapper', async () => {
    const sheetFlushRef = { current: null }
    render(<EditorContentLayout {...createModel({
      cssVars: { '--editor-accent': '#155dff' },
      isSheet: true,
      sheetFlushRef,
      activeTab: {
        entry: {
          path: '/vault/project/budget.md',
          filename: 'budget.md',
          title: 'Budget',
        },
        content: 'Metric,January\nRevenue,1200',
      },
    })} />)

    const sheetEditor = await screen.findByTestId('sheet-editor')

    expect(sheetEditor).toHaveAttribute('data-path', '/vault/project/budget.md')
    expect(sheetEditor).toHaveAttribute('data-content', 'Metric,January\nRevenue,1200')
    expect(sheetEditor).toHaveAttribute('data-has-flush-ref', 'true')
    expect(screen.queryByTestId('single-editor-view')).not.toBeInTheDocument()
    expect(sheetEditor.closest('.editor-content-wrapper')).toBeNull()
    const findScope = sheetEditor.closest('[data-editor-find-scope="true"]')
    expect(findScope).toHaveClass(
      'editor-scroll-area',
      'editor-scroll-area--sheet',
    )
    expect(findScope).toHaveStyle({ '--editor-accent': '#155dff' })
  })
})


it('retains reading position when the loading fallback remounts the editor', async () => {
  const model = createModel({ activeTab: { entry: { path: '/vault/reading-position.md', filename: 'reading-position.md', title: 'Reading' }, content: '# Reading' } })
  const first = render(<EditorContentLayout {...model} />)
  const scroll = first.container.querySelector<HTMLElement>('.editor-scroll-area')
  if (!scroll) throw new Error('Missing rich scroll host')
  await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())) })
  scroll.scrollTop = 725
  fireEvent.scroll(scroll)
  first.unmount()
  const second = render(<EditorContentLayout {...model} />)
  expect(second.container.querySelector('.editor-scroll-area')?.scrollTop).toBe(725)
})
