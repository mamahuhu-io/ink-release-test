import { screen, fireEvent, act, within, waitFor } from '@testing-library/react'
import { beforeEach, describe, it, expect, vi } from 'vitest'
import { formatShortcutDisplay } from '../hooks/appCommandCatalog'
import { RUNTIME_STYLE_NONCE } from '../lib/runtimeStyleNonce'
import type { FileEntry } from '../types'
import { resetDocumentRootPreferencesStore } from '../utils/documentRootPreferencesStore'
import { EditorTestHarness as Editor, blockNoteCreation, blockNoteViewState, defaultProps, flushEditorSwapWork, mockContent, mockEditor, mockTab, render, renderEditor, resetEditorTestState, runConfiguredPlainTextPaste } from './Editor.helpers.test'
import { mockEntry } from './editorEntryFixture'

describe('Editor rendering', () => {
  beforeEach(() => {
    resetEditorTestState()
  })

  it('shows empty state when no tabs are open', () => {
    const quickOpenHint = formatShortcutDisplay({ display: '⌘P' })
    const newDocumentHint = formatShortcutDisplay({ display: '⌘N' })
    const { container } = renderEditor()
    expect(screen.getByText('Open or create a Markdown document')).toBeInTheDocument()
    const shortcutHint = Array.from(container.querySelectorAll('span.text-xs.text-muted-foreground'))
      .find((element) => element.textContent === `${quickOpenHint} to search · ${newDocumentHint} to create`)

    expect(shortcutHint).toBeInTheDocument()
  })

  it('renders an invisible drag region in the empty state', () => {
    const { container } = renderEditor()
    const dragRegion = container.querySelector('[data-testid="editor-empty-state-drag-region"]')

    expect(dragRegion).toHaveAttribute('data-tauri-drag-region')
    expect(dragRegion).toHaveAttribute('aria-hidden', 'true')
  })

  it('pastes SQL wildcard plain text without treating the asterisk as Markdown', () => {
    const { defaultPasteHandler, handled, pasteText } = runConfiguredPlainTextPaste('SELECT * FROM OPENQUERY')

    expect(handled).toBe(true)
    expect(pasteText).toHaveBeenCalledWith('SELECT * FROM OPENQUERY')
    expect(defaultPasteHandler).not.toHaveBeenCalled()
  })

  it('keeps plain Markdown emphasis on the BlockNote default paste path', () => {
    const { defaultPasteHandler, pasteText } = runConfiguredPlainTextPaste('*italic*')

    expect(defaultPasteHandler).toHaveBeenCalledTimes(1)
    expect(pasteText).not.toHaveBeenCalled()
  })

  it('installs direct Markdown serialization on editors without pmSchema', () => {
    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
    })

    expect((mockEditor as { blocksToMarkdownDirect?: unknown }).blocksToMarkdownDirect).toEqual(expect.any(Function))
  })

  it('renders an in-app image preview for binary image tabs', () => {
    const imageEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/assets/photo.png',
      filename: 'photo.png',
      title: 'photo.png',
      fileKind: 'binary',
    }

    renderEditor({
      tabs: [{ entry: imageEntry, content: '' }],
      activeTabPath: imageEntry.path,
      entries: [imageEntry],
    })

    const preview = screen.getByTestId('file-preview')
    expect(preview).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('img', { name: 'photo.png' })).toHaveAttribute(
      'src',
      'asset://localhost/%2Fvault%2Fassets%2Fphoto.png',
    )
    expect(screen.queryByTestId('blocknote-view')).not.toBeInTheDocument()
  })

  it('renders an in-app PDF preview for binary PDF tabs', () => {
    const pdfEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/assets/report.pdf',
      filename: 'report.pdf',
      title: 'report.pdf',
      fileKind: 'binary',
    }

    renderEditor({
      tabs: [{ entry: pdfEntry, content: '' }],
      activeTabPath: pdfEntry.path,
      entries: [pdfEntry],
    })

    expect(screen.getByTestId('pdf-file-preview')).toHaveAttribute(
      'data',
      expect.stringMatching(/^asset:\/\/localhost\/%2Fvault%2Fassets%2Freport\.pdf\?ink_pdf_preview=/u),
    )
    expect(screen.queryByTestId('blocknote-view')).not.toBeInTheDocument()
  })

  it('renders HTML in-app and switches to editable source from the mode menu', async () => {
    const standalonePreviewEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/reports/status.html',
      filename: 'status.html',
      title: 'status.html',
      fileKind: 'text',
    }

    renderEditor({
      tabs: [{ entry: standalonePreviewEntry, content: '' }],
      activeTabPath: standalonePreviewEntry.path,
      entries: [standalonePreviewEntry],
      documentRootPath: '/vault',
    })

    expect(screen.getByTestId('html-file-preview')).toBeInTheDocument()
    expect(screen.getByTestId('html-file-preview').parentElement).toHaveAttribute('data-document-pdf-export-root', 'true')
    expect(screen.queryByTestId('blocknote-view')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open the raw editor' }))

    expect(await screen.findByTestId('raw-editor-codemirror')).toBeInTheDocument()
    expect(screen.queryByTestId('html-file-preview')).not.toBeInTheDocument()

    act(() => {
      resetDocumentRootPreferencesStore()
    })
  })

  it('exports the rendered HTML preview through the PDF flow', async () => {
    const standaloneEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/reports/status.html',
      filename: 'status.html',
      title: 'status.html',
      fileKind: 'text',
    }
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})

    try {
      renderEditor({
        tabs: [{ entry: standaloneEntry, content: '' }],
        activeTabPath: standaloneEntry.path,
        entries: [standaloneEntry],
        documentRootPath: '/vault',
      })

      fireEvent.pointerDown(screen.getByRole('button', { name: 'Document actions' }), { button: 0, ctrlKey: false })
      fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Export PDF…' }))

      await waitFor(() => expect(print).toHaveBeenCalledOnce())
      window.dispatchEvent(new Event('afterprint'))
    } finally {
      print.mockRestore()
    }
  })

  it('shows a graceful fallback when an image preview fails to render', () => {
    const imageEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/assets/broken.png',
      filename: 'broken.png',
      title: 'broken.png',
      fileKind: 'binary',
    }

    renderEditor({
      tabs: [{ entry: imageEntry, content: '' }],
      activeTabPath: imageEntry.path,
      entries: [imageEntry],
    })

    fireEvent.error(screen.getByRole('img', { name: 'broken.png' }))

    expect(screen.getByTestId('file-preview-fallback')).toHaveTextContent('Image preview failed')
    expect(screen.getByRole('button', { name: 'Open in default app' })).toBeInTheDocument()
  })

  it('shows an explicit unsupported-file fallback for non-image binary tabs', () => {
    const binaryEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/assets/archive.zip',
      filename: 'archive.zip',
      title: 'archive.zip',
      fileKind: 'binary',
    }

    renderEditor({
      tabs: [{ entry: binaryEntry, content: '' }],
      activeTabPath: binaryEntry.path,
      entries: [binaryEntry],
    })

    expect(screen.getByTestId('file-preview-fallback')).toHaveTextContent('Preview unavailable')
    expect(screen.getByTitle('ZIP file')).toBeInTheDocument()
  })

  it('moves focus back to the document list when Escape is pressed on the file preview', () => {
    const imageEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/assets/photo.png',
      filename: 'photo.png',
      title: 'photo.png',
      fileKind: 'binary',
    }

    render(
      <>
        <div data-testid="document-list-container" role="listbox" aria-label="Notes" tabIndex={0} />
        <Editor
          {...defaultProps}
          tabs={[{ entry: imageEntry, content: '' }]}
          activeTabPath={imageEntry.path}
          entries={[imageEntry]}
        />
      </>,
    )

    const preview = screen.getByTestId('file-preview')
    preview.focus()
    fireEvent.keyDown(preview, { key: 'Escape' })

    expect(screen.getByTestId("document-list-container")).toHaveFocus()
  })

  it('passes the runtime CSP style nonce into BlockNote and TipTap', () => {
    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
    })

    expect(blockNoteCreation.options.at(-1)).toMatchObject({
      _tiptapOptions: {
        injectNonce: RUNTIME_STYLE_NONCE,
      },
    })
  })

  it('keeps Tab reserved for rich-editor indentation instead of UI focus navigation', () => {
    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
    })

    expect(blockNoteCreation.options.at(-1)).toMatchObject({
      tabBehavior: 'prefer-indent',
    })
  })

  it('registers a rich-editor flush hook for pending BlockNote changes', async () => {
    const onContentChange = vi.fn()
    const flushPendingEditorContentRef = { current: null as ((path: string) => void) | null }
    mockEditor.replaceBlocks.mockClear()

    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
      onContentChange,
      flushPendingEditorContentRef,
    })

    await vi.waitFor(() => {
      expect(blockNoteViewState.onChange).toEqual(expect.any(Function))
      expect(flushPendingEditorContentRef.current).toEqual(expect.any(Function))
    })
    await flushEditorSwapWork()

    mockEditor.document = [{
      type: 'paragraph',
      content: [{ type: 'text', text: 'Edited rich body.', styles: {} }],
      children: [],
    }]

    act(() => {
      blockNoteViewState.onChange?.()
    })
    expect(onContentChange).not.toHaveBeenCalled()

    act(() => {
      flushPendingEditorContentRef.current?.(mockEntry.path)
    })

    expect(onContentChange).toHaveBeenCalledWith(
      mockEntry.path,
      expect.stringContaining('Edited rich body.'),
    )
  })

  it('does not parse active sheets through the hidden rich editor', async () => {
    const sheetEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/project/model.md',
      filename: 'model.md',
      title: 'Model',
      display: 'sheet',
    }
    mockEditor.tryParseMarkdownToBlocks.mockClear()

    renderEditor({
      tabs: [{
        entry: sheetEntry,
        content: '---\n_display: sheet\n---\nMetric,January\nRevenue,1200',
      }],
      activeTabPath: sheetEntry.path,
      entries: [sheetEntry],
    })
    await flushEditorSwapWork()

    expect(await screen.findByTestId('sheet-editor')).toHaveAttribute('data-path', sheetEntry.path)
    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalled()
  })

  it('keeps the rich editor out of spellcheck without disabling IME autocorrection', () => {
    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
    })

    const editable = screen.getByTestId('blocknote-editable')
    expect(editable).toHaveAttribute('spellcheck', 'false')
    expect(editable).toHaveAttribute('autocomplete', 'off')
    expect(editable).not.toHaveAttribute('autocorrect')
    expect(editable).not.toHaveAttribute('autocapitalize')
  })

  it('renders compact document actions', async () => {
    renderEditor({
      onDeleteDocument: vi.fn(),
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
    })

    expect(screen.getByRole('button', { name: 'Open the raw editor' })).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Document actions' }), { button: 0, ctrlKey: false })
    expect(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Delete file…' })).toBeInTheDocument()
  })

  it('keeps editor chrome visible while active note content is loading', () => {
    renderEditor({
      tabs: [],
      activeTabPath: mockEntry.path,
      entries: [mockEntry],
      inspectorCollapsed: false,
      inspectorEntry: mockEntry,
      inspectorContent: mockContent,
    })

    expect(screen.queryByRole('button', { name: 'Document actions' })).not.toBeInTheDocument()
    expect(screen.getAllByText('History').length).toBeGreaterThan(0)
    expect(screen.queryByText('Open or create a Markdown document')).not.toBeInTheDocument()
    expect(screen.queryByTestId('blocknote-view')).not.toBeInTheDocument()
    expect(screen.queryByTestId('editor-content-skeleton')).not.toBeInTheDocument()
  })

  it('hides the legacy title field for untitled draft notes', () => {
    const draftEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/untitled-note-1700000000.md',
      filename: 'untitled-note-1700000000.md',
      title: 'Untitled Note 1700000000',
      hasH1: false,
    }
    const draftTab = {
      entry: draftEntry,
      content: '---\ntype: Note\nstatus: Active\n---\n',
    }

    render(
      <Editor
        {...defaultProps}
        tabs={[draftTab]}
        activeTabPath={draftEntry.path}
        entries={[draftEntry]}
        getDocumentStatus={() => 'unsaved'}
      />
    )

    expect(screen.queryByTestId('title-field-input')).not.toBeInTheDocument()
    expect(screen.getByTestId('blocknote-view')).toBeInTheDocument()
  })

  it('renders git diff in the document actions menu when file is modified', async () => {
    render(
      <Editor
        {...defaultProps}
        tabs={[mockTab]}
        activeTabPath={mockEntry.path}
        getDocumentStatus={() => 'modified'}
        onLoadDiff={async () => '+ added line'}
      />
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Document actions' }), { button: 0, ctrlKey: false })
    expect(within(await screen.findByRole('menu')).getByRole('menuitemcheckbox', { name: 'Git diff' })).toBeInTheDocument()
  })

  it('includes inspector panel', () => {
    render(
      <Editor
        {...defaultProps}
        inspectorCollapsed={false}
        inspectorEntry={mockEntry}
        inspectorContent={mockContent}
      />
    )
    expect(screen.getAllByText('History').length).toBeGreaterThan(0)
  })

  it('renders the table of contents panel from the active note content', async () => {
    mockEditor.document = [
      { id: 'toc-heading', type: 'heading', content: [{ type: 'text', text: 'Table Heading' }], props: { level: 2 }, children: [] },
    ]

    render(
      <Editor
        {...defaultProps}
        tabs={[mockTab]}
        activeTabPath={mockEntry.path}
        inspectorEntry={mockEntry}
        inspectorContent={`${mockContent}\n\n## Table Heading`}
      />
    )

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Sidebar' }), { button: 0, ctrlKey: false })
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Open table of contents' }))

    expect(screen.getByTestId('table-of-contents-panel')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Table Heading' }, { timeout: 5000 })).toBeInTheDocument()
  })
})
