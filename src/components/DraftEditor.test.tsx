import { render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DraftWorkspace } from '../hooks/useDraftWorkspace'
import { DraftEditor } from './DraftEditor'

const mock = vi.hoisted(() => ({ realSerialization: false, preprocess: vi.fn((source: string) => source), changed: null as null | (() => void), serialize: null as null | (() => string), editor: { document: [] as unknown[], tryParseMarkdownToBlocks: vi.fn(async () => []), replaceBlocks: vi.fn(), focus: vi.fn(), onChange: vi.fn((callback: () => void) => { mock.changed = callback; return () => {} }) } }))
vi.mock('@blocknote/react', () => ({ useCreateBlockNote: () => mock.editor }))
vi.mock('./richEditorExtensions', () => ({ createDocumentEditorExtensions: () => [] }))
vi.mock('./editorSchemaModel', () => ({ schema: {} }))
vi.mock('./SingleEditorView', () => ({ SingleEditorView: ({ onChange }: { onChange: () => void }) => { mock.changed = onChange; return null } }))
vi.mock('./RawEditorView', () => ({ RawEditorView: () => null }))
vi.mock('../utils/richEditorMarkdown', async importOriginal => {
  const actual = await importOriginal<typeof import('../utils/richEditorMarkdown')>()
  return { ...actual, installRichEditorMarkdownSerializer: () => {}, preProcessRichEditorMarkdown: mock.preprocess, injectRichEditorMarkdownBlocks: (blocks: unknown) => blocks,
    serializeRichEditorDocumentToMarkdown: (options: Parameters<typeof actual.serializeRichEditorDocumentToMarkdown>[0]) => mock.realSerialization ? actual.serializeRichEditorDocumentToMarkdown({ ...options, editor: { ...options.editor, blocksToMarkdownLossy: () => '![upload](asset://localhost/%2Fprivate%2FApplication%20Support%2Fdocument-drafts%2Fv1%2Fowned%2Fattachments%2Fimage.png)' } }) : '# Normalized\n' }

})

describe('draft source preservation', () => {
  it('keeps the reading position when reactivating a retained editor', async () => {
    const workspace = { closingIds: [], savingIds: [], save: vi.fn(), upload: vi.fn(), edit: vi.fn(), registerSerializer: () => () => {} } as unknown as DraftWorkspace
    const document = { kind: 'draft', id: crypto.randomUUID(), content: '# Reading', revision: 0, backedUpRevision: 0 } as Parameters<typeof DraftEditor>[0]['document']
    const props = { document, workspace, locale: 'en' as const, entries: [], report: vi.fn(), onNavigateWikilink: vi.fn() }
    const rendered = render(<DraftEditor {...props} active />)
    const scroll = rendered.container.querySelector<HTMLElement>('.editor__content')
    if (!scroll) throw new Error('Missing draft scroll host')
    await waitFor(() => expect(mock.editor.focus).toHaveBeenCalled())
    rendered.rerender(<DraftEditor {...props} active={false} />)
    scroll.scrollTop = 600
    mock.editor.focus.mockImplementationOnce(() => { scroll.scrollTop = 0 })
    rendered.rerender(<DraftEditor {...props} active />)
    expect(scroll.scrollTop).toBe(600)
  })
  it('preserves untouched Markdown and serializes a subsequent editor transaction', async () => {
    const edit = vi.fn()
    const workspace = { closingIds: [], savingIds: [], save: vi.fn(), upload: vi.fn(), edit, flush: vi.fn(), registerSerializer: (_id: string, serialize: () => string) => { mock.serialize = serialize; return () => {} } } as unknown as DraftWorkspace
    const document = { kind: 'draft', id: crypto.randomUUID(), content: '#   Original\n\n', revision: 0, backedUpRevision: 0 } as Parameters<typeof DraftEditor>[0]['document']
    render(<DraftEditor document={document} workspace={workspace} active locale="en" entries={[]} report={vi.fn()} onNavigateWikilink={vi.fn()} />)
    await waitFor(() => expect(mock.editor.focus).toHaveBeenCalled())
    expect(mock.serialize?.()).toBe(document.content)
    mock.changed?.()
    expect(mock.serialize?.()).toBe(document.content)
    mock.editor.document.push({ type: 'paragraph', content: 'changed' })
    expect(mock.serialize?.()).toBe('# Normalized\n')
  })
  it('resolves saved relative images against the selected document directory', async () => {
    const workspace = { closingIds: [], savingIds: [], save: vi.fn(), upload: vi.fn(), edit: vi.fn(), registerSerializer: () => () => {} } as unknown as DraftWorkspace
    const document = { kind: 'file', id: crypto.randomUUID(), content: '![pixel](attachments/pixel.png)', revision: 0, persistedRevision: 0, entry: { path: '/chosen/folder/saved.md', filename: 'saved.md' } } as Parameters<typeof DraftEditor>[0]['document']
    render(<DraftEditor document={document} workspace={workspace} active locale="en" entries={[]} report={vi.fn()} onNavigateWikilink={vi.fn()} />)
    await waitFor(() => expect(mock.preprocess).toHaveBeenCalledWith(document.content, '/chosen/folder', '/chosen/folder/saved.md'))
  })
  it('retains private upload URLs when serializing a bound file', async () => {
    mock.editor.focus.mockClear()
    mock.realSerialization = true
    const document = { kind: 'file', id: crypto.randomUUID(), content: '# Saved\n', revision: 0, persistedRevision: 0, entry: { path: '/chosen/saved.md', filename: 'saved.md' } } as Parameters<typeof DraftEditor>[0]['document']
    const workspace = { closingIds: [], savingIds: [], save: vi.fn(), upload: vi.fn(), edit: vi.fn(), registerSerializer: (_id: string, serialize: () => string) => { mock.serialize = serialize; return () => {} } } as unknown as DraftWorkspace
    render(<DraftEditor document={document} workspace={workspace} active locale="en" entries={[]} report={vi.fn()} onNavigateWikilink={vi.fn()} />)
    await waitFor(() => expect(mock.serialize?.()).toBe(document.content))
    await waitFor(() => expect(mock.editor.focus).toHaveBeenCalled())
    mock.editor.document.push({ type: 'paragraph', content: 'upload' })
    expect(mock.serialize?.()).toContain('asset://localhost/%2Fprivate%2FApplication%20Support')
    mock.realSerialization = false
  })
})
