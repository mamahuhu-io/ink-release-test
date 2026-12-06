import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useEditorTabSwap } from './useEditorTabSwap'
import { clearParsedDocumentBlockCache } from './editorParsedBlockCache'
import { blocksA, createDeferred, createSwapHarness, flushEditorTick, flushQueuedFrames, makeBlankBodyTab, makeMockEditor, makeTab, makeTextParagraphBlock, makeUntitledTab } from './useEditorTabSwap.test-utils'

describe('useEditorTabSwap lifecycle', () => {
  afterEach(() => {
    clearParsedDocumentBlockCache()
    vi.restoreAllMocks()
  })

  it('swaps in the new note when the path updates before tabs catch up', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'March 2024')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [tabA], activeTabPath: 'b.md' })
    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalled()

    await rerenderWith({ tabs: [tabB] })

    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(
      expect.stringContaining('March 2024'),
    )
    expect(mockEditor.replaceBlocks).toHaveBeenCalled()
  })

  it('signals when the target tab content has been applied', async () => {
    const swapListener = vi.fn()
    window.addEventListener('ink:editor-tab-swapped', swapListener)

    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'March 2024')

    const { rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })
    swapListener.mockClear()

    await rerenderWith({ tabs: [tabB], activeTabPath: 'b.md' })

    expect(swapListener).toHaveBeenCalledTimes(1)
    const event = swapListener.mock.calls[0][0] as CustomEvent
    expect(event.detail.path).toBe('b.md')

    window.removeEventListener('ink:editor-tab-swapped', swapListener)
  })

  it('hard-resets the editor when the target note body is blank', async () => {
    const populatedTab = makeTab('a.md', 'Note A')
    const untitledTab = makeBlankBodyTab('untitled.md')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [populatedTab], activeTabPath: 'a.md', rawMode: false },
    })
    mockEditor._tiptapEditor.commands.setContent.mockClear()
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [untitledTab], activeTabPath: 'untitled.md' })

    expect(mockEditor._tiptapEditor.commands.setContent).not.toHaveBeenCalled()
    expect(mockEditor.replaceBlocks).toHaveBeenCalledWith(
      expect.any(Array),
      [expect.objectContaining({ id: expect.any(String), type: 'paragraph' })],
    )
  })

  it('renders empty H1 untitled notes via repaired BlockNote blocks', async () => {
    const populatedTab = makeTab('a.md', 'Note A')
    const untitledTab = makeUntitledTab('untitled.md')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [populatedTab], activeTabPath: 'a.md', rawMode: false },
    })
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()
    mockEditor._tiptapEditor.commands.setContent.mockClear()

    await rerenderWith({ tabs: [untitledTab], activeTabPath: 'untitled.md' })

    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalled()
    expect(mockEditor._tiptapEditor.commands.setContent).not.toHaveBeenCalled()
    expect(mockEditor.replaceBlocks).toHaveBeenCalledWith(
      expect.any(Array),
      [
        expect.objectContaining({ id: expect.any(String), type: 'heading' }),
        expect.objectContaining({ id: expect.any(String), type: 'paragraph' }),
      ],
    )
  })

  it('renders empty H1 typed notes with template content under the title as repaired blocks', async () => {
    const populatedTab = makeTab('a.md', 'Note A')
    const typedUntitledTab = makeUntitledTab('untitled-note-123.md', 'Untitled Project 1', '## Objective\n\n')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [populatedTab], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks.mockReturnValue([
          {
            type: 'heading',
            props: { level: 2 },
            content: [{ type: 'text', text: 'Objective', styles: {} }],
            children: [],
          },
        ])
      },
    })
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor._tiptapEditor.commands.setContent.mockClear()

    await rerenderWith({ tabs: [typedUntitledTab], activeTabPath: typedUntitledTab.entry.path })

    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith('## Objective\n\n')
    expect(mockEditor._tiptapEditor.commands.setContent).not.toHaveBeenCalled()
    expect(mockEditor.replaceBlocks).toHaveBeenCalledWith(
      expect.any(Array),
      [
        expect.objectContaining({ id: expect.any(String), type: 'heading' }),
        expect.objectContaining({ id: expect.any(String), type: 'heading' }),
      ],
    )
  })

  it('keeps immediate typing when an untitled note template parse resolves late', async () => {
    const templateParse = createDeferred<unknown[]>()
    const populatedTab = makeTab('a.md', 'Note A')
    const typedUntitledTab = makeUntitledTab('untitled-note-123.md', 'Untitled Project 1', '## Objective\n\n')
    const editorContainer = document.createElement('div')
    const editable = document.createElement('div')
    const userTypedBlocks = [
      {
        type: 'heading',
        props: { level: 1 },
        content: [{ type: 'text', text: 'Fast Title', styles: {} }],
        children: [],
      },
      makeTextParagraphBlock('Typed before the template finished rendering'),
    ]
    editorContainer.className = 'editor__blocknote-container'
    editable.contentEditable = 'true'
    editorContainer.appendChild(editable)
    document.body.appendChild(editorContainer)

    try {
      const { docRef, mockEditor, result, rerenderWith } = await createSwapHarness({
        initialProps: { tabs: [populatedTab], activeTabPath: 'a.md', rawMode: false },
        setupEditor: (editor) => {
          editor.tryParseMarkdownToBlocks.mockReturnValue(templateParse.promise)
        },
      })
      mockEditor.replaceBlocks.mockClear()
      mockEditor.tryParseMarkdownToBlocks.mockClear()

      await rerenderWith({ tabs: [typedUntitledTab], activeTabPath: typedUntitledTab.entry.path })
      await flushEditorTick()
      expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith('## Objective\n\n')
      docRef.current = userTypedBlocks
      act(() => {
        editable.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }))
        result.current.handleEditorChange()
      })

      await act(async () => {
        templateParse.resolve([makeTextParagraphBlock('Late template')])
        await Promise.resolve()
      })

      expect(mockEditor.replaceBlocks).not.toHaveBeenCalled()
      expect(docRef.current).toBe(userTypedBlocks)
    } finally {
      editorContainer.remove()
    }
  })

  it('clears stale editor DOM selection before switching notes', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')

    const { rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })

    const container = document.createElement('div')
    container.className = 'editor__blocknote-container'
    const editable = document.createElement('div')
    editable.contentEditable = 'true'
    editable.textContent = 'Old note caret'
    container.appendChild(editable)
    document.body.appendChild(container)

    try {
      const range = document.createRange()
      const textNode = editable.firstChild
      expect(textNode).not.toBeNull()
      if (!textNode) throw new Error('Expected the editor caret text node')
      range.setStart(textNode, 4)
      range.collapse(true)
      const selection = window.getSelection()
      expect(selection).not.toBeNull()
      if (!selection) throw new Error('Expected a DOM selection')
      selection.removeAllRanges()
      selection.addRange(range)
      editable.focus()

      expect(selection.rangeCount).toBe(1)

      await rerenderWith({ tabs: [tabB], activeTabPath: 'b.md' })

      expect(window.getSelection()?.rangeCount).toBe(0)
      expect(document.activeElement).not.toBe(editable)
    } finally {
      container.remove()
    }
  })

  it('resets stale TipTap selection before applying a switched note', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor._tiptapEditor.state.doc.content.size = 3
      },
    })
    mockEditor._tiptapEditor.commands.setTextSelection.mockClear()

    await rerenderWith({ tabs: [tabB], activeTabPath: 'b.md' })

    expect(mockEditor._tiptapEditor.commands.setTextSelection).toHaveBeenCalledWith(1)
    expect(mockEditor.replaceBlocks).toHaveBeenCalled()
  })

  it('ignores editor change events before the pending tab swap applies a new untitled note', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const onContentChange = vi.fn()
    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })

    const populatedTab = makeTab('a.md', 'Note A')
    const untitledTab = makeUntitledTab('untitled.md')

    const { result, rerender } = renderHook(
      ({ tabs, activeTabPath }) => useEditorTabSwap({
        tabs, activeTabPath, editor: mockEditor as never, onContentChange,
      }),
      { initialProps: { tabs: [populatedTab], activeTabPath: 'a.md' } },
    )

    await act(() => new Promise(r => setTimeout(r, 0)))

    rerender({ tabs: [untitledTab], activeTabPath: 'untitled.md' })

    act(() => {
      result.current.handleEditorChange()
    })

    expect(onContentChange).not.toHaveBeenCalled()

    await flushEditorTick()
  })

  it('ignores delayed programmatic change events until a swapped note frame commits', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    const frameCallbacks: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frameCallbacks.push(cb)
      return frameCallbacks.length
    })

    const onContentChange = vi.fn()
    const staleAlphaBlocks = [{
      type: 'paragraph',
      content: [{ type: 'text', text: 'Stale Alpha body', styles: {} }],
      children: [],
    }]
    const docRef = { current: staleAlphaBlocks as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })
    mockEditor.blocksToMarkdownLossy.mockReturnValue('Stale Alpha body')

    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')

    const { result, rerender } = renderHook(
      ({ tabs, activeTabPath }) => useEditorTabSwap({
        tabs,
        activeTabPath,
        editor: mockEditor as never,
        onContentChange,
      }),
      { initialProps: { tabs: [tabA], activeTabPath: 'a.md' } },
    )

    await act(() => new Promise(r => setTimeout(r, 0)))
    flushQueuedFrames(frameCallbacks)
    onContentChange.mockClear()

    mockEditor.replaceBlocks.mockImplementation(() => {
      // Simulate BlockNote reporting a programmatic change before its document
      // getter reflects the new note content.
    })
    docRef.current = staleAlphaBlocks

    rerender({ tabs: [tabB], activeTabPath: 'b.md' })
    await flushEditorTick()

    act(() => {
      result.current.handleEditorChange()
      result.current.flushPendingEditorChange()
    })

    expect(onContentChange).not.toHaveBeenCalled()

    flushQueuedFrames(frameCallbacks)
  })

  it('re-parses from tab.content when rawMode transitions from true to false', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })

    const tabA = makeTab('a.md', 'Note A')

    const { rerender } = renderHook(
      ({ tabs, activeTabPath, rawMode }) => useEditorTabSwap({
        tabs, activeTabPath, editor: mockEditor as never, rawMode,
      }),
      { initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false as boolean } },
    )

    // Initial load — parses and caches blocks
    await act(() => new Promise(r => setTimeout(r, 0)))

    // Enter raw mode
    rerender({ tabs: [tabA], activeTabPath: 'a.md', rawMode: true })
    await act(() => new Promise(r => setTimeout(r, 0)))

    // Simulate raw editing: tab content was updated externally
    const updatedTab = {
      ...tabA,
      content: '---\ntitle: Updated Title\n---\n\n# Updated Title\n\nNew body content.',
    }
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    // Exit raw mode with updated content
    rerender({ tabs: [updatedTab], activeTabPath: 'a.md', rawMode: false })
    await act(() => new Promise(r => setTimeout(r, 0)))

    // Verify re-parse happened with updated body content
    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(
      expect.stringContaining('Updated Title'),
    )
    expect(mockEditor.replaceBlocks).toHaveBeenCalled()
  })

  it('keeps formula Markdown visible when raw mode exits into a parser failure', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })
    const parseError = new Error('BlockNote parser failed on math')
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const formulaTab = {
      ...makeTab('a.md', 'Formula'),
      content: [
        '---',
        'title: Formula',
        '---',
        '',
        '# Formula',
        '',
        'Pasted math:',
        '',
        '$$',
        '\\begin{aligned}',
        'x &= y + 1',
        '\\end{aligned}',
        '$$',
      ].join('\n'),
    }

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [makeTab('a.md', 'Formula')], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks.mockImplementation((markdown: string) => {
          if (markdown.includes('@@INK_MATH_BLOCK:')) throw parseError
          return blocksA
        })
      },
    })

    await rerenderWith({ rawMode: true })
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [formulaTab], rawMode: false })

    const appliedBlocks = mockEditor.replaceBlocks.mock.calls[0]?.[1] as Array<{ content?: Array<{ text?: string }> }>
    const renderedText = appliedBlocks
      .flatMap(block => block.content?.map(part => part.text ?? '') ?? [])
      .join('\n')

    expect(renderedText).toContain('# Formula')
    expect(renderedText).toContain('Pasted math:')
    expect(renderedText).toContain('\\begin{aligned}')
    expect(warnSpy).toHaveBeenCalledWith(
      '[editor] Rendering a.md as plain Markdown because BlockNote could not parse it:',
      parseError,
    )
  })

  it('does not skip swap when rawMode is on (editor hidden)', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })

    const tabA = makeTab('a.md', 'Note A')

    const { rerender } = renderHook(
      ({ tabs, activeTabPath, rawMode }) => useEditorTabSwap({
        tabs, activeTabPath, editor: mockEditor as never, rawMode,
      }),
      { initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false as boolean } },
    )

    await act(() => new Promise(r => setTimeout(r, 0)))
    mockEditor.replaceBlocks.mockClear()

    // Enter raw mode and update content
    const updatedTab = { ...tabA, content: '---\ntitle: Changed\n---\n\n# Changed\n\nEdited.' }
    rerender({ tabs: [updatedTab], activeTabPath: 'a.md', rawMode: true })
    await act(() => new Promise(r => setTimeout(r, 0)))

    // While in raw mode, the editor should NOT be updated
    expect(mockEditor.replaceBlocks).not.toHaveBeenCalled()
  })

  it('preserves content through multiple BlockNote→raw→BlockNote cycles', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })

    const tabA = makeTab('a.md', 'Note A')

    const { rerender } = renderHook(
      ({ tabs, activeTabPath, rawMode }) => useEditorTabSwap({
        tabs, activeTabPath, editor: mockEditor as never, rawMode,
      }),
      { initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false as boolean } },
    )
    await act(() => new Promise(r => setTimeout(r, 0)))

    // Cycle 1: raw mode on → edit → raw mode off
    rerender({ tabs: [tabA], activeTabPath: 'a.md', rawMode: true })
    await act(() => new Promise(r => setTimeout(r, 0)))

    const edit1 = { ...tabA, content: '---\ntitle: Edit 1\n---\n\n# Edit 1\n\nFirst edit.' }
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    rerender({ tabs: [edit1], activeTabPath: 'a.md', rawMode: false })
    await act(() => new Promise(r => setTimeout(r, 0)))
    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(
      expect.stringContaining('Edit 1'),
    )

    // Cycle 2: raw mode on → edit → raw mode off
    rerender({ tabs: [edit1], activeTabPath: 'a.md', rawMode: true })
    await act(() => new Promise(r => setTimeout(r, 0)))

    const edit2 = { ...tabA, content: '---\ntitle: Edit 2\n---\n\n# Edit 2\n\nSecond edit.' }
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    rerender({ tabs: [edit2], activeTabPath: 'a.md', rawMode: false })
    await act(() => new Promise(r => setTimeout(r, 0)))
    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(
      expect.stringContaining('Edit 2'),
    )
  })
})
