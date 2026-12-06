import { screen, fireEvent, act } from '@testing-library/react'
import { beforeEach, describe, it, expect, vi } from 'vitest'


import type { FileEntry } from '../types'
import { bindDocumentRootPreferencesStore, resetDocumentRootPreferencesStore } from '../utils/documentRootPreferencesStore'
import { EditorTestHarness as Editor, capturedSuggestionState, defaultProps, flushEditorSwapWork, mockContent, mockEditor, mockTab, render, renderEditor, resetEditorTestState, runConfiguredPlainTextPaste } from './Editor.helpers.test'
import { mockEntry } from './editorEntryFixture'

describe('Editor document updates', () => {
  beforeEach(() => {
    resetEditorTestState()
  })
  const openingAngle = String.fromCharCode(60)
  const closingAngle = String.fromCharCode(62)
  it.each([
    `The C file includes ${openingAngle}time.h${closingAngle}.`,
    `${openingAngle}time.h${closingAngle}`,
    `#include ${openingAngle}limits.h${closingAngle}`,
    `Render literal ${openingAngle}strong${closingAngle} text safely`,
  ])('preserves angle-bracketed plain text literally: %s', (text) => {
    const { defaultPasteHandler, handled, pasteText } = runConfiguredPlainTextPaste(text)

    expect(handled).toBe(true)
    expect(pasteText).toHaveBeenCalledWith(text)
    expect(defaultPasteHandler).not.toHaveBeenCalled()
  })

  it.each([
    ['renders tab bar with open tabs', {}],
    ['shows BlockNote editor when a tab is active', {}],
    ['renders editor for modified file without breadcrumb status', { getDocumentStatus: () => 'modified' as const }],
    ['renders editor for new file without breadcrumb status', { getDocumentStatus: () => 'new' as const }],
  ])('%s', (_label, overrides) => {
    renderEditor({
      tabs: [mockTab],
      activeTabPath: mockEntry.path,
      ...overrides,
    })

    expect(screen.getByTestId('blocknote-view')).toBeInTheDocument()
  })

  const supportedContent = {
    brackets: 'Text containing literal [[brackets]].',
    html: '```html\n<p>Retained HTML block</p>\n```',
    whiteboard: '```tldraw\n{}\n```',
  }
  it.each(Object.entries(supportedContent))('keeps supported document content available in the rich editor: %s', async (_kind, content) => {
    renderEditor({ tabs: [{ entry: mockEntry, content }], activeTabPath: mockEntry.path, entries: [mockEntry] })
    await flushEditorSwapWork()
    expect(screen.queryByTestId('raw-editor-codemirror')).not.toBeInTheDocument()
    expect(screen.getByTestId('blocknote-editable')).toBeInTheDocument()
  })

  // Regression: editor content did not appear on first load because BlockNote's
  // replaceBlocks/insertBlocks internally calls flushSync, which fails silently
  // when invoked from within React's useEffect. Fix: defer outside the effect.
  it('applies parsed content blocks after deferred swap work (regression: flushSync-in-lifecycle)', async () => {
    const testBlocks = [
      { id: 'b1', type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }], props: {}, children: [] },
    ]
    mockEditor.tryParseMarkdownToBlocks.mockResolvedValue(testBlocks)
    mockEditor.replaceBlocks.mockClear()
    mockEditor.insertBlocks.mockClear()

    render(
      <Editor
        {...defaultProps}
        tabs={[mockTab]}
        activeTabPath={mockEntry.path}
      />
    )

    // Content swap is deferred via queueMicrotask — should NOT be called synchronously
    expect(mockEditor.replaceBlocks).not.toHaveBeenCalled()

    // After microtask + async parse resolve, blocks should be applied
    await vi.waitFor(() => {
      expect(mockEditor.replaceBlocks).toHaveBeenCalled()
    })

    // Clean up mock for other tests
    mockEditor.tryParseMarkdownToBlocks.mockResolvedValue([])
    mockEditor.replaceBlocks.mockClear()
    mockEditor.insertBlocks.mockClear()
  })

  it('does not apply note A raw content to note B when raw mode closes during note B load', async () => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      {
        zoom: null,
        view_mode: null,
        editor_mode: null,
        tag_colors: null,
        status_colors: null,
        property_display_modes: null,
        inbox: null,
      },
      vi.fn(),
    )

    const rawToggleRef = { current: (() => {}) as () => void }
    const onContentChange = vi.fn()
    const documentA = {
      entry: {
        ...mockEntry,
        path: '/vault/project/note-a.md',
        filename: 'note-a.md',
        title: 'Note A',
      },
      content: '---\ntitle: Note A\n---\n\n# Note A\n\nAlpha body.',
    }
    const documentBEntry: FileEntry = {
      ...mockEntry,
      path: '/vault/project/note-b.md',
      filename: 'note-b.md',
      title: 'Note B',
    }
    const documentB = {
      entry: documentBEntry,
      content: '---\ntitle: Note B\n---\n\n# Note B\n\nBravo body.',
    }

    const { rerender } = render(
      <Editor
        {...defaultProps}
        tabs={[documentA]}
        activeTabPath={documentA.entry.path}
        entries={[documentA.entry, documentBEntry]}
        onContentChange={onContentChange}
        rawToggleRef={rawToggleRef}
      />,
    )

    await vi.waitFor(() => {
      expect(typeof rawToggleRef.current).toBe('function')
    })

    await act(async () => {
      await rawToggleRef.current()
    })
    onContentChange.mockClear()
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    rerender(
      <Editor
        {...defaultProps}
        tabs={[documentA]}
        activeTabPath={documentB.entry.path}
        entries={[documentA.entry, documentBEntry]}
        onContentChange={onContentChange}
        rawToggleRef={rawToggleRef}
      />,
    )

    await act(async () => {
      await rawToggleRef.current()
    })

    expect(onContentChange).not.toHaveBeenCalledWith(documentB.entry.path, documentA.content)

    rerender(
      <Editor
        {...defaultProps}
        tabs={[documentA, documentB]}
        activeTabPath={documentB.entry.path}
        entries={[documentA.entry, documentB.entry]}
        onContentChange={onContentChange}
        rawToggleRef={rawToggleRef}
      />,
    )

    await vi.waitFor(() => {
      expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(expect.stringContaining('Note B'))
    })
    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalledWith(expect.stringContaining('Note A'))

    resetDocumentRootPreferencesStore()
  })

  it('updates the open raw editor when tab content changes externally', async () => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      {
        zoom: null,
        view_mode: null,
        editor_mode: null,
        tag_colors: null,
        status_colors: null,
        property_display_modes: null,
        inbox: null,
      },
      vi.fn(),
    )

    const rawToggleRef = { current: (() => {}) as () => void }
    const initialContent = '---\nowner: [[Alice]]\nstatus: Active\n---\n\n# Test Project\n\nBody.\n'
    const updatedContent = '---\nowner: [[Bob]]\nstatus: Active\n---\n\n# Test Project\n\nBody.\n'
    const initialTab = { entry: mockEntry, content: initialContent }
    const updatedTab = { entry: mockEntry, content: updatedContent }

    const { rerender } = render(
      <Editor
        {...defaultProps}
        tabs={[initialTab]}
        activeTabPath={mockEntry.path}
        entries={[mockEntry]}
        rawToggleRef={rawToggleRef}
      />,
    )

    await vi.waitFor(() => {
      expect(typeof rawToggleRef.current).toBe('function')
    })

    await act(async () => {
      await rawToggleRef.current()
    })

    await vi.waitFor(() => {
      expect(screen.getByTestId('raw-editor-codemirror').textContent).toContain('owner: [[Alice]]')
    })

    rerender(
      <Editor
        {...defaultProps}
        tabs={[updatedTab]}
        activeTabPath={mockEntry.path}
        entries={[mockEntry]}
        rawToggleRef={rawToggleRef}
      />,
    )

    await vi.waitFor(() => {
      expect(screen.getByTestId('raw-editor-codemirror').textContent).toContain('owner: [[Bob]]')
    })

    resetDocumentRootPreferencesStore()
  })

  it('opens raw mode from unchanged rich content without rewriting pasted markdown source', async () => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      {
        zoom: null,
        view_mode: null,
        editor_mode: null,
        tag_colors: null,
        status_colors: null,
        property_display_modes: null,
        inbox: null,
      },
      vi.fn(),
    )

    const rawToggleRef = { current: (() => {}) as () => void }
    const sourceContent = '---\ntitle: Pasted\n---\nFirst pasted line\nSecond pasted line\n'
    const pastedTab = { entry: mockEntry, content: sourceContent }
    const originalMarkdownSerializer = mockEditor.blocksToMarkdownLossy.getMockImplementation()
    mockEditor.blocksToMarkdownLossy.mockReturnValue('First pasted line\\\\\n\\\\\nSecond pasted line\n')

    try {
      render(
        <Editor
          {...defaultProps}
          tabs={[pastedTab]}
          activeTabPath={mockEntry.path}
          entries={[mockEntry]}
          rawToggleRef={rawToggleRef}
        />,
      )

      await vi.waitFor(() => {
        expect(typeof rawToggleRef.current).toBe('function')
      })

      await act(async () => {
        await rawToggleRef.current()
      })

      await vi.waitFor(() => {
        expect(screen.getByTestId('raw-editor-codemirror').textContent).toContain('First pasted line')
      })
      expect(screen.getByTestId('raw-editor-codemirror').textContent).toContain('Second pasted line')
      expect(screen.getByTestId('raw-editor-codemirror').textContent).not.toContain('\\\\')
    } finally {
      mockEditor.blocksToMarkdownLossy.mockImplementation(originalMarkdownSerializer)
      resetDocumentRootPreferencesStore()
    }
  })
})


describe('click empty editor space', () => {
  it('focuses editor at end of last block when clicking empty space below content', () => {
    mockEditor.focus.mockClear()
    mockEditor.setTextCursorPosition.mockClear()

    render(
      <Editor {...defaultProps} tabs={[mockTab]} activeTabPath={mockEntry.path} />
    )

    const container = getEditorBlankSpaceContainer()
    expect(container).toBeTruthy()

    // Click directly on the container (simulates clicking empty space below content)
    fireEvent.click(container)

    expect(mockEditor.setTextCursorPosition).toHaveBeenCalledWith('1', 'end')
    expect(mockEditor.focus).toHaveBeenCalled()
  })

  it('does not interfere with clicks on contenteditable elements', () => {
    mockEditor.focus.mockClear()
    mockEditor.setTextCursorPosition.mockClear()

    render(
      <Editor {...defaultProps} tabs={[mockTab]} activeTabPath={mockEntry.path} />
    )

    // Simulate clicking on a contenteditable child (which ProseMirror would handle)
    const container = getEditorBlankSpaceContainer()
    const editableDiv = document.createElement('div')
    editableDiv.setAttribute('contenteditable', 'true')
    container.appendChild(editableDiv)

    fireEvent.click(editableDiv)

    expect(mockEditor.setTextCursorPosition).not.toHaveBeenCalled()
    // Clean up
    container.removeChild(editableDiv)
  })

  it('restores the cursor to the H1 when clicking the title block', async () => {
    mockEditor.focus.mockClear()
    mockEditor.setTextCursorPosition.mockClear()
    mockEditor.document = [
      { id: 'title', type: 'heading', content: [{ type: 'text', text: 'Alpha Project', styles: {} }], props: { level: 1 }, children: [] },
      { id: 'body', type: 'paragraph', content: [], props: {}, children: [] },
    ]

    render(
      <Editor {...defaultProps} tabs={[mockTab]} activeTabPath={mockEntry.path} />
    )

    const container = getEditorBlankSpaceContainer()
    const editableDiv = document.createElement('div')
    editableDiv.setAttribute('contenteditable', 'true')
    const heading = document.createElement('h1')
    heading.textContent = 'Alpha Project'
    heading.setAttribute('data-content-type', 'heading')
    heading.setAttribute('data-level', '1')
    editableDiv.appendChild(heading)
    container.appendChild(editableDiv)

    fireEvent.click(heading)
    await act(() => Promise.resolve())

    expect(mockEditor.setTextCursorPosition).toHaveBeenCalledWith('title', 'end')
    expect(mockEditor.focus).toHaveBeenCalled()

    container.removeChild(editableDiv)
  })

})

describe('archived note behavior', () => {
  it('does not apply legacy archive semantics when user metadata changes', () => {
    const { rerender } = render(
      <Editor {...defaultProps} tabs={[mockTab]} activeTabPath={mockEntry.path} onUnarchiveDocument={vi.fn()} />
    )
    expect(screen.queryByTestId('archived-document-banner')).not.toBeInTheDocument()

    const archivedEntry = { ...mockEntry, archived: true }
    const archivedTab = { entry: archivedEntry, content: mockContent }
    rerender(
      <Editor {...defaultProps} entries={[archivedEntry]} tabs={[archivedTab]} activeTabPath={mockEntry.path} onUnarchiveDocument={vi.fn()} />
    )
    expect(screen.queryByTestId('archived-document-banner')).not.toBeInTheDocument()
  })

  it('keeps ordinary editing available regardless of legacy archive metadata', () => {
    const archivedEntry: FileEntry = { ...mockEntry, archived: true }
    const archivedTab = { entry: archivedEntry, content: mockContent }
    const { rerender } = render(
      <Editor {...defaultProps} entries={[archivedEntry]} tabs={[archivedTab]} activeTabPath={archivedEntry.path} onUnarchiveDocument={vi.fn()} />
    )
    expect(screen.queryByTestId('archived-document-banner')).not.toBeInTheDocument()

    const unarchivedEntry = { ...archivedEntry, archived: false }
    const unarchivedTab = { entry: unarchivedEntry, content: mockContent }
    rerender(
      <Editor {...defaultProps} entries={[unarchivedEntry]} tabs={[unarchivedTab]} activeTabPath={archivedEntry.path} onUnarchiveDocument={vi.fn()} />
    )
    expect(screen.queryByTestId('archived-document-banner')).not.toBeInTheDocument()
  })
})

describe('document editor suggestions', () => {
  beforeEach(() => resetEditorTestState())

  it('offers Markdown and emoji insertion without knowledge-link autocomplete', () => {
    renderEditor({ tabs: [mockTab], activeTabPath: mockEntry.path })
    expect(capturedSuggestionState.getItemsByTrigger['/']).toBeTypeOf('function')
    expect(capturedSuggestionState.getItemsByTrigger[':']).toBeTypeOf('function')
    expect(capturedSuggestionState.getItemsByTrigger['[[']).toBeUndefined()
    expect(capturedSuggestionState.getItemsByTrigger['@']).toBeUndefined()
  })
})

function getEditorBlankSpaceContainer() {
  const container = document.querySelector('.editor__blocknote-container')
  if (!container) throw new Error('Editor blank-space container is missing')
  return container
}
