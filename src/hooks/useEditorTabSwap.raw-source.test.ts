import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearParsedDocumentBlockCache } from './editorParsedBlockCache'
import { createSwapHarness, makeTab, makeTextParagraphBlock } from './useEditorTabSwap.test-utils'

describe('rich editor source after raw document switches', () => {
  afterEach(() => {
    clearParsedDocumentBlockCache()
    vi.restoreAllMocks()
  })

  it.each([false, true])('renders edited source across a raw document switch (delayed target: %s)', async delayedTarget => {
    const first = makeTab('raw-source-first.md', 'First')
    const second = makeTab('raw-source-second.md', 'Second')
    const updated = { ...first, content: `${first.content}\n\nSaved raw paragraph.` }
    const harness = await createSwapHarness({
      initialProps: { tabs: [first, second], activeTabPath: first.entry.path, rawMode: false },
      setupEditor(editor) {
        editor.tryParseMarkdownToBlocks.mockImplementation(markdown => [makeTextParagraphBlock(markdown)])
      },
    })

    await harness.rerenderWith({ rawMode: true })
    await harness.rerenderWith({ tabs: delayedTarget ? [updated] : [updated, second] })
    await harness.rerenderWith({ activeTabPath: second.entry.path, rawMode: false })
    await harness.rerenderWith({ tabs: [updated, second] })
    await harness.rerenderWith({ activeTabPath: first.entry.path })

    expect(JSON.stringify(harness.mockEditor.document)).toContain('Saved raw paragraph.')
  })

  it('renders edited source when raw mode ends on the same document', async () => {
    const first = makeTab('raw-source-same.md', 'First')
    const updated = { ...first, content: `${first.content}\n\nSame document raw paragraph.` }
    const harness = await createSwapHarness({
      initialProps: { tabs: [first], activeTabPath: first.entry.path, rawMode: false },
      setupEditor(editor) {
        editor.tryParseMarkdownToBlocks.mockImplementation(markdown => [makeTextParagraphBlock(markdown)])
      },
    })

    await harness.rerenderWith({ rawMode: true, tabs: [updated] })
    await harness.rerenderWith({ rawMode: false })

    expect(JSON.stringify(harness.mockEditor.document)).toContain('Same document raw paragraph.')
  })
})
