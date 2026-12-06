import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { RICH_EDITOR_CHANGE_DEBOUNCE_MS, useEditorTabSwap } from './useEditorTabSwap'
import { clearParsedDocumentBlockCache } from './editorParsedBlockCache'
import { blocksA, createSwapHarness, makeLongDocumentBlocks, makeMockEditor, makeTab, makeTextParagraphBlock } from './useEditorTabSwap.test-utils'

describe('useEditorTabSwap content', () => {
  afterEach(() => {
    clearParsedDocumentBlockCache()
    vi.restoreAllMocks()
  })

  it.each(['', '\n', '\n\n'])('keeps exact source after a delayed unchanged rich-editor notification (ending %j)', async ending => {
    const content = `# Exact source\n\nOriginal body.${ending}`
    const tab = { ...makeTab('saved.md', 'Exact source'), content }
    const onContentChange = vi.fn()
    const { docRef, mockEditor, result } = await createSwapHarness({
      initialProps: { tabs: [tab], activeTabPath: 'saved.md', rawMode: false },
      onContentChange,
    })
    mockEditor.blocksToMarkdownLossy.mockReturnValue('# Exact source\n\nOriginal body.\n')
    docRef.current = structuredClone(docRef.current)
    act(() => {
      result.current.handleEditorChange()
      result.current.flushPendingEditorChange()
    })
    expect(onContentChange).not.toHaveBeenCalled()
    expect(mockEditor.blocksToMarkdownLossy).not.toHaveBeenCalled()
    docRef.current[0] = makeTextParagraphBlock('An intentional edit')
    mockEditor.blocksToMarkdownLossy.mockReturnValue('An intentional edit\n')
    act(() => {
      result.current.handleEditorChange()
      result.current.flushPendingEditorChange()
    })
    expect(onContentChange).toHaveBeenCalledWith('saved.md', 'An intentional edit\n')
  })

  it('saves BlockNote image asset URLs as document root-relative attachment links', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false, documentRootPath: '/vault' },
      onContentChange,
    })

    docRef.current = [{
      type: 'image',
      props: { url: 'asset://localhost/%2Fvault%2Fattachments%2Fshot.png' },
      children: [],
    }]
    mockEditor.blocksToMarkdownLossy.mockReturnValue(
      '![shot](asset://localhost/%2Fvault%2Fattachments%2Fshot.png)\n',
    )

    act(() => {
      result.current.handleEditorChange()
      result.current.flushPendingEditorChange()
    })

    expect(onContentChange).toHaveBeenCalledWith(
      'a.md',
      '---\ntitle: Note A\n---\n![shot](attachments/shot.png)\n',
    )
  })

  it('flushes pending rich-text edits before entering raw mode', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, rerender, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      onContentChange,
    })

    docRef.current = [makeTextParagraphBlock('Typed draft before raw mode')]
    mockEditor.blocksToMarkdownLossy.mockReturnValue('Typed draft before raw mode\n')

    act(() => {
      result.current.handleEditorChange()
    })
    expect(onContentChange).not.toHaveBeenCalled()

    act(() => {
      rerender({ tabs: [tabA], activeTabPath: 'a.md', rawMode: true })
    })
    await act(async () => { await Promise.resolve() })

    expect(onContentChange).toHaveBeenCalledWith(
      'a.md',
      '---\ntitle: Note A\n---\nTyped draft before raw mode\n',
    )
  })

  it('flushes unsaved file attachment blocks as portable links before switching notes', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, rerender, result } = await createSwapHarness({
      initialProps: { tabs: [tabA, tabB], activeTabPath: 'a.md', rawMode: false, documentRootPath: '/vault' },
      onContentChange,
    })

    docRef.current = [{
      type: 'file',
      props: {
        name: 'project brief.pdf',
        url: '/vault/attachments/project brief.pdf',
      },
      children: [],
    }]
    mockEditor.blocksToMarkdownLossy.mockClear()
    mockEditor.blocksToMarkdownLossy.mockReturnValue('unreachable lossy markdown')

    act(() => {
      result.current.handleEditorChange()
    })
    expect(onContentChange).not.toHaveBeenCalled()

    act(() => {
      rerender({ tabs: [tabA, tabB], activeTabPath: 'b.md', rawMode: false, documentRootPath: '/vault' })
    })
    await act(async () => { await Promise.resolve() })

    const attachmentHtmlLikeFixtures = ['---\ntitle: Note A\n---\n[project brief.pdf](<attachments/project brief.pdf>)\n']
    expect(onContentChange).toHaveBeenCalledWith(
      'a.md',
      attachmentHtmlLikeFixtures.at(0),
    )
    expect(mockEditor.blocksToMarkdownLossy).not.toHaveBeenCalled()
  })

  it('serializes rich inline math nodes back to Markdown on editor changes', async () => {
    vi.spyOn(document, 'querySelector').mockReturnValue({ scrollTop: 0 } as unknown as Element)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const onContentChange = vi.fn()
    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })
    mockEditor.blocksToMarkdownLossy.mockImplementation((blocks: unknown[]) => (
      (blocks as Array<{ content?: Array<{ text?: string }> }>)
        .map((block) => block.content?.map((item) => item.text ?? '').join('') ?? '')
        .join('\n\n')
    ))

    const tabA = makeTab('a.md', 'Note A')

    const { result } = renderHook(
      () => useEditorTabSwap({
        tabs: [tabA],
        activeTabPath: 'a.md',
        editor: mockEditor as never,
        onContentChange,
      }),
    )

    await act(() => new Promise(r => setTimeout(r, 0)))

    docRef.current = [{
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Inline ', styles: {} },
        { type: 'mathInline', props: { latex: 'x^2' } },
      ],
      children: [],
    }]

    act(() => {
      result.current.handleEditorChange()
    })

    expect(onContentChange).not.toHaveBeenCalled()

    act(() => {
      result.current.flushPendingEditorChange()
    })

    expect(onContentChange).toHaveBeenCalledWith(
      'a.md',
      '---\ntitle: Note A\n---\nInline $x^2$\n',
    )
  })

  it('coalesces rich-editor serialization for a 4000-word note', async () => {
    const tabA = makeTab('long.md', 'Long Note')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'long.md', rawMode: false },
      onContentChange,
    })
    const longBlocks = makeLongDocumentBlocks(4200)
    docRef.current = longBlocks
    mockEditor.blocksToMarkdownLossy.mockImplementation((blocks: unknown[]) => (
      (blocks as Array<{ content?: Array<{ text?: string }> }>)
        .map((block) => block.content?.map((item) => item.text ?? '').join('') ?? '')
        .join('\n\n')
    ))
    mockEditor.blocksToMarkdownLossy.mockClear()

    vi.useFakeTimers()
    try {
      act(() => {
        result.current.handleEditorChange()
        result.current.handleEditorChange()
        result.current.handleEditorChange()
      })
      expect(mockEditor.blocksToMarkdownLossy).not.toHaveBeenCalled()
      expect(onContentChange).not.toHaveBeenCalled()

      act(() => {
        vi.advanceTimersByTime(RICH_EDITOR_CHANGE_DEBOUNCE_MS - 1)
      })
      expect(mockEditor.blocksToMarkdownLossy).not.toHaveBeenCalled()

      act(() => {
        vi.advanceTimersByTime(1)
      })

      expect(mockEditor.blocksToMarkdownLossy).toHaveBeenCalledTimes(1)
      expect(onContentChange).toHaveBeenCalledTimes(1)
      expect(onContentChange.mock.calls[0][1].split(/\s+/).length).toBeGreaterThan(4000)
    } finally {
      vi.useRealTimers()
    }
  })

  it('flushes pending rich-editor content before switching notes', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, rerender, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      onContentChange,
    })
    docRef.current = [{
      type: 'paragraph',
      content: [{ type: 'text', text: 'Changed before switch', styles: {} }],
      children: [],
    }]
    mockEditor.blocksToMarkdownLossy.mockReturnValue('Changed before switch\n')

    vi.useFakeTimers()
    try {
      act(() => {
        result.current.handleEditorChange()
      })

      expect(onContentChange).not.toHaveBeenCalled()

      act(() => {
        rerender({ tabs: [tabA, tabB], activeTabPath: 'b.md', rawMode: false })
      })
      await act(async () => { await Promise.resolve() })

      expect(onContentChange).toHaveBeenCalledWith(
        'a.md',
        '---\ntitle: Note A\n---\nChanged before switch\n',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('persists the first rich edit in an empty plain Markdown document', async () => {
    const tab = { ...makeTab('empty.md', 'Empty'), content: '' }
    const onContentChange = vi.fn()
    const { docRef, mockEditor, result } = await createSwapHarness({
      initialProps: { tabs: [tab], activeTabPath: 'empty.md' }, onContentChange,
    })
    docRef.current = [makeTextParagraphBlock('First words')]
    mockEditor.blocksToMarkdownLossy.mockReturnValue('First words\n')
    act(() => { result.current.handleEditorChange(); result.current.flushPendingEditorChange() })
    expect(onContentChange).toHaveBeenCalledWith('empty.md', 'First words\n')
  })

  it('flushes pending rich-editor content before a switched-away tab is removed', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')
    const onContentChange = vi.fn()
    const { docRef, mockEditor, rerender, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      onContentChange,
    })
    docRef.current = [{
      type: 'paragraph',
      content: [{ type: 'text', text: 'Changed before close', styles: {} }],
      children: [],
    }]
    mockEditor.blocksToMarkdownLossy.mockReturnValue('Changed before close\n')

    vi.useFakeTimers()
    try {
      act(() => {
        result.current.handleEditorChange()
      })

      expect(onContentChange).not.toHaveBeenCalled()

      act(() => {
        rerender({ tabs: [tabB], activeTabPath: 'b.md', rawMode: false })
      })
      await act(async () => { await Promise.resolve() })

      expect(onContentChange).toHaveBeenCalledWith(
        'a.md',
        '---\ntitle: Note A\n---\nChanged before close\n',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('reopens a switched-away note with the rich-editor content that was flushed during the switch', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')
    const savedContentByPath = new Map<string, string>()
    const onContentChange = vi.fn((path: string, content: string) => {
      savedContentByPath.set(path, content)
    })
    const { docRef, mockEditor, rerenderWith, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      onContentChange,
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks.mockImplementation((markdown: string) => [
          makeTextParagraphBlock(markdown.includes('Changed before switch')
            ? 'Changed before switch'
            : 'Parsed tab body'),
        ])
      },
    })

    docRef.current = [makeTextParagraphBlock('Changed before switch')]
    mockEditor.blocksToMarkdownLossy.mockReturnValue('Changed before switch\n')

    act(() => {
      result.current.handleEditorChange()
    })

    await rerenderWith({ tabs: [tabA, tabB], activeTabPath: 'b.md' })

    const flushedTabAContent = savedContentByPath.get('a.md')
    expect(flushedTabAContent).toBe('---\ntitle: Note A\n---\nChanged before switch\n')

    if (flushedTabAContent === undefined) throw new Error('Expected the flushed tab content')
    mockEditor.replaceBlocks.mockClear()
    mockEditor.tryParseMarkdownToBlocks.mockClear()

    await rerenderWith({
      tabs: [{ ...tabA, content: flushedTabAContent }, tabB],
      activeTabPath: 'a.md',
    })

    const appliedBlocks = mockEditor.replaceBlocks.mock.calls.at(-1)?.[1] as Array<{
      content?: Array<{ text?: string }>
    }>
    const appliedText = appliedBlocks
      .flatMap(block => block.content?.map(part => part.text ?? '') ?? [])
      .join('\n')

    expect(appliedText).toContain('Changed before switch')
  })

  it('rejects unserializable mixed paragraph and list content without crashing', async () => {
    const tabA = makeTab('mixed.md', 'Mixed Note')
    const onContentChange = vi.fn()
    const serializationHtmlLikeDiagnostics = [
      'Invalid content for node blockContainer: <paragraph("User"), blockGroup(blockContainer(bulletListItem("Task")))>',
    ]
    const serializationError = new RangeError(serializationHtmlLikeDiagnostics.at(0))
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { docRef, mockEditor, result } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'mixed.md', rawMode: false },
      onContentChange,
    })

    docRef.current = [{
      type: 'paragraph',
      content: [{ type: 'text', text: 'User', styles: {} }],
      children: [{
        type: 'bulletListItem',
        content: [{ type: 'text', text: 'Task', styles: {} }],
        children: [],
      }],
    }]
    mockEditor.blocksToMarkdownLossy.mockImplementation(() => {
      throw serializationError
    })

    act(() => {
      result.current.handleEditorChange()
    })

    expect(() => {
      act(() => {
        result.current.flushPendingEditorChange()
      })
    }).not.toThrow()
    expect(onContentChange).not.toHaveBeenCalled()
    expect(consoleSpy).toHaveBeenCalledWith(
      '[editor] Skipped editor change because BlockNote document could not be serialized:',
      serializationError,
    )
  })

})
