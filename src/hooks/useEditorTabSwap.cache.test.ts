import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useEditorTabSwap } from './useEditorTabSwap'
import { cacheParsedDocumentBlocks, clearParsedDocumentBlockCache } from './editorParsedBlockCache'
import { blocksA, createDeferred, createSwapHarness, flushEditorTick, flushQueuedFrames, makeMockEditor, makeTab, makeTextParagraphBlock } from './useEditorTabSwap.test-utils'

describe('useEditorTabSwap cache', () => {
  afterEach(() => {
    clearParsedDocumentBlockCache()
    vi.restoreAllMocks()
  })

  it('does not cache the previous document while a cached tab swap is waiting for paint', async () => {
    const tabA = makeTab('paint-a.md', 'Paint A')
    const tabB = makeTab('paint-b.md', 'Paint B')
    const { mockEditor, docRef, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA, tabB], activeTabPath: tabA.entry.path },
      setupEditor(editor) {
        editor.tryParseMarkdownToBlocks.mockImplementation((markdown: string) => [makeTextParagraphBlock(markdown)])
      },
    })
    await rerenderWith({ activeTabPath: tabB.entry.path })
    expect(JSON.stringify(docRef.current)).toContain('Paint B')
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length })
    await rerenderWith({ activeTabPath: tabA.entry.path })
    await rerenderWith({ tabs: [{ ...tabA }, { ...tabB }] })
    flushQueuedFrames(frames)
    await flushEditorTick()
    flushQueuedFrames(frames)
    await flushEditorTick()
    expect(JSON.stringify(mockEditor.document)).toContain('Paint A')
    expect(JSON.stringify(mockEditor.document)).not.toContain('Paint B')
  })

  it('reuses cached editor blocks when reopening a recently visited note', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })

    await rerenderWith({ tabs: [tabB], activeTabPath: 'b.md' })

    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [tabA], activeTabPath: 'a.md' })

    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalled()
    expect(mockEditor.replaceBlocks).toHaveBeenCalled()
  })

  it('uses parsed block cache for a note that was warmed before opening', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')
    const warmedBlocks = [makeTextParagraphBlock('Warmed body')]
    cacheParsedDocumentBlocks({
      path: tabB.entry.path,
      sourceContent: tabB.content,
      blocks: warmedBlocks,
      scrollTop: 0,
    })

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })
    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [tabB], activeTabPath: 'b.md' })

    expect(mockEditor.tryParseMarkdownToBlocks).not.toHaveBeenCalled()
    expect(mockEditor.replaceBlocks.mock.calls[0][1]).toEqual([
      expect.objectContaining({
        content: [{ type: 'text', text: 'Warmed body', styles: {} }],
      }),
    ])
  })

  it('ignores stale same-path parse results when tab content refreshes', async () => {
    const staleParse = createDeferred<unknown[]>()
    const freshParse = createDeferred<unknown[]>()
    const tabA = makeTab('a.md', 'Note A')
    const refreshedTabA = {
      ...tabA,
      content: '---\ntitle: Note A\n---\n\n# Note A\n\nFresh filesystem content.',
    }
    const staleBlocks = [makeTextParagraphBlock('Stale content')]
    const freshBlocks = [makeTextParagraphBlock('Fresh filesystem content')]

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks
          .mockReturnValueOnce(staleParse.promise)
          .mockReturnValueOnce(freshParse.promise)
      },
    })

    await rerenderWith({ tabs: [refreshedTabA], activeTabPath: 'a.md' })
    mockEditor.replaceBlocks.mockClear()

    await act(async () => {
      staleParse.resolve(staleBlocks)
      await Promise.resolve()
    })

    expect(mockEditor.replaceBlocks).not.toHaveBeenCalled()

    await act(async () => {
      freshParse.resolve(freshBlocks)
      await Promise.resolve()
    })

    expect(mockEditor.replaceBlocks).toHaveBeenCalledTimes(1)
    expect(mockEditor.replaceBlocks.mock.calls[0][1]).toEqual([
      expect.objectContaining({
        content: [{ type: 'text', text: 'Fresh filesystem content', styles: {} }],
      }),
    ])
  })

  it('re-parses when the active tab content changes without a path change', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const refreshedTabA = {
      ...tabA,
      content: '---\ntitle: Note A\n---\n\n# Note A\n\nFresh after pull.',
    }

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
    })

    mockEditor.tryParseMarkdownToBlocks.mockClear()
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [refreshedTabA], activeTabPath: 'a.md' })

    expect(mockEditor.tryParseMarkdownToBlocks).toHaveBeenCalledWith(
      expect.stringContaining('Fresh after pull.'),
    )
    expect(mockEditor.replaceBlocks).toHaveBeenCalled()
  })

  it('repairs parsed blocks with missing ids before applying them to the editor', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const malformedTab = {
      ...makeTab('malformed.md', 'Malformed'),
      content: '---\ntitle: Malformed\n---\n\n# Malformed\n\n- Parent\n  - Child',
    }

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks.mockReturnValue([
          {
            type: 'bulletListItem',
            content: [{ type: 'text', text: 'Parent', styles: {} }],
            children: [
              {
                type: 'bulletListItem',
                content: [{ type: 'text', text: 'Child', styles: {} }],
                children: [],
              },
            ],
          },
        ])
      },
    })
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [malformedTab], activeTabPath: 'malformed.md' })

    const appliedBlocks = mockEditor.replaceBlocks.mock.calls[0][1]
    expect(appliedBlocks).toEqual([
      expect.objectContaining({
        id: expect.any(String),
        children: [
          expect.objectContaining({
            id: expect.any(String),
          }),
        ],
      }),
    ])
  })

  it('replaces non-object malformed parsed blocks before applying them to the editor', async () => {
    const tabA = makeTab('a.md', 'Note A')
    const malformedTab = {
      ...makeTab('malformed.md', 'Malformed'),
      content: '---\ntitle: Malformed\n---\n\n# Malformed\n\nRecovered body.',
    }

    const { mockEditor, rerenderWith } = await createSwapHarness({
      initialProps: { tabs: [tabA], activeTabPath: 'a.md', rawMode: false },
      setupEditor: (editor) => {
        editor.tryParseMarkdownToBlocks.mockReturnValue([
          null,
          'dangling content',
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Parent', styles: {} }],
            children: [
              undefined,
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Child', styles: {} }],
                children: [],
              },
            ],
          },
        ])
      },
    })
    mockEditor.replaceBlocks.mockClear()

    await rerenderWith({ tabs: [malformedTab], activeTabPath: 'malformed.md' })

    const appliedBlocks = mockEditor.replaceBlocks.mock.calls[0][1]
    expect(appliedBlocks).toEqual([
      expect.objectContaining({ id: expect.any(String), type: 'paragraph', content: [], children: [] }),
      expect.objectContaining({ id: expect.any(String), type: 'paragraph', content: [], children: [] }),
      expect.objectContaining({
        id: expect.any(String),
        content: [{ type: 'text', text: 'Parent', styles: {} }],
        children: [],
      }),
      expect.objectContaining({ id: expect.any(String), type: 'paragraph', content: [], children: [] }),
      expect.objectContaining({
        id: expect.any(String),
        content: [{ type: 'text', text: 'Child', styles: {} }],
        children: [],
      }),
    ])
  })

})

describe('useEditorTabSwap scroll position', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('restores each note scroll position when switching tabs', async () => {
    const scrollEl = document.createElement('div')
    scrollEl.className = 'editor-scroll-area'
    scrollEl.innerHTML = '<div class="editor__blocknote-container"></div>'
    document.body.append(scrollEl)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { cb(0); return 0 })
    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)

    const tabA = makeTab('a.md', 'Note A')
    const tabB = makeTab('b.md', 'Note B')

    const rendered = renderHook(
      ({ tabs, activeTabPath }) => useEditorTabSwap({
        tabs,
        activeTabPath,
        editor: mockEditor as never,
      }),
      { initialProps: { tabs: [tabA, tabB], activeTabPath: 'a.md' } },
    )
    await flushEditorTick()

    scrollEl.scrollTop = 240
    rendered.rerender({ tabs: [tabA, tabB], activeTabPath: 'b.md' })
    await flushEditorTick()
    expect(scrollEl.scrollTop).toBe(0)

    scrollEl.scrollTop = 75
    rendered.rerender({ tabs: [tabA, tabB], activeTabPath: 'a.md' })
    await flushEditorTick()
    expect(scrollEl.scrollTop).toBe(240)

    rendered.rerender({ tabs: [tabA, tabB], activeTabPath: 'b.md' })
    await flushEditorTick()
    expect(scrollEl.scrollTop).toBe(75)
    rendered.unmount()
    scrollEl.remove()
  })

  it('defaults to scroll top 0 for newly opened note', async () => {
    const scrollEl = { scrollTop: 0 }
    vi.spyOn(document, 'querySelector').mockReturnValue(scrollEl as unknown as Element)
    const rAF = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0 })

    const docRef = { current: blocksA as unknown[] }
    const mockEditor = makeMockEditor(docRef)
    Object.defineProperty(mockEditor, 'document', { get: () => docRef.current })

    const tabA = makeTab('a.md', 'Note A')

    renderHook(
      ({ tabs, activeTabPath }) => useEditorTabSwap({
        tabs,
        activeTabPath,
        editor: mockEditor as never,
      }),
      { initialProps: { tabs: [tabA], activeTabPath: 'a.md' } },
    )

    await act(() => new Promise(r => setTimeout(r, 0)))

    // For a fresh note, scroll should go to 0
    expect(rAF).toHaveBeenCalled()
    expect(scrollEl.scrollTop).toBe(0)
  })

})
