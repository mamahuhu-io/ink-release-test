import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { undoDepth } from '@tiptap/pm/history'
import { BlockNoteEditor } from '@blocknote/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RichEditorFindBar } from './RichEditorFindBar'
import { createRichEditorFindExtension } from './richEditorFindExtension'
import { createEditorFindSession } from './editorFindSession'
import { collapsedSectionHiddenBlockIds, toggleCollapsedHeading } from './inkCollapsedSections'

const cleanups: (() => void)[] = []
afterEach(() => { cleanups.splice(0).forEach(cleanup => { cleanup() }) })

function setup() {
  const mount = document.createElement('div')
  mount.className = 'editor__blocknote-container'
  document.body.appendChild(mount)
  const editor = BlockNoteEditor.create({
    extensions: [createRichEditorFindExtension()],
    initialContent: [
      { id: 'heading', type: 'heading', props: { level: 2 }, content: 'Section' },
      { id: 'body', type: 'paragraph', content: 'Alpha beta Alpha' },
      { id: 'next', type: 'heading', props: { level: 2 }, content: 'Other section' },
    ],
  })
  editor.mount(mount)
  const onReplaceInSource = vi.fn()
  const session = createEditorFindSession()
  const props = { editor, path: '/a.md', request: { id: 1, path: '/a.md', replace: false, session }, onReplaceInSource }
  const rendered = render(<RichEditorFindBar {...props} />)
  cleanups.push(() => { rendered.unmount(); editor.unmount(); mount.remove() })
  return { editor, mount, props, rendered, session }
}

describe('rendered find', () => {
  it('keeps matches visible while input is focused, without changing document, caret or undo state', async () => {
    const { editor, mount } = setup()
    const view = editor.prosemirrorView
    const doc = view.state.doc
    const selection = view.state.selection
    const historyDepth = undoDepth(view.state)
    const changes = vi.fn()
    const unsubscribe = editor.onChange(changes)
    cleanups.unshift(unsubscribe)
    const input = screen.getByRole('searchbox')
    fireEvent.change(input, { target: { value: 'Alpha' } })
    await waitFor(() => expect(mount.querySelectorAll('.ink-find-match')).toHaveLength(2))
    expect(view.state.doc).toBe(doc)
    expect(view.state.selection.eq(selection)).toBe(true)
    expect(changes).not.toHaveBeenCalled()
    expect(undoDepth(view.state)).toBe(historyDepth)
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 })
    expect(screen.getByTestId('raw-editor-find-count')).toHaveTextContent('1 / 2')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByTestId('raw-editor-find-count')).toHaveTextContent('2 / 2')
    fireEvent.keyDown(input, { key: 'Escape' })
    await waitFor(() => expect(mount.querySelectorAll('.ink-find-match')).toHaveLength(0))
    expect(view.state.doc).toBe(doc)
  })

  it('updates results after editing and hands query/options to explicit source replacement', async () => {
    const { editor, props, session } = setup()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Alpha' } })
    fireEvent.click(screen.getByRole('button', { name: 'Match case' }))
    act(() => { editor.updateBlock('body', { content: 'Alpha Omega' }) })
    await waitFor(() => expect(screen.getByTestId('raw-editor-find-count')).toHaveTextContent('1 / 1'))
    fireEvent.click(screen.getByRole('button', { name: 'Replace in source…' }))
    expect(props.onReplaceInSource).toHaveBeenCalledOnce()
    expect(session.read()).toMatchObject({ query: 'Alpha', caseSensitive: true, replace: true, open: true })
  })

  it('restores a temporarily expanded section after closing find', async () => {
    const { editor } = setup()
    act(() => toggleCollapsedHeading(editor, 'heading'))
    expect(collapsedSectionHiddenBlockIds(editor).has('body')).toBe(true)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Alpha' } })
    await waitFor(() => expect(collapsedSectionHiddenBlockIds(editor).has('body')).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Close find' }))
    await waitFor(() => expect(collapsedSectionHiddenBlockIds(editor).has('body')).toBe(true))
  })
})


describe('editor-focused find keyboard behavior', () => {
  it('closes with Escape from the document and preserves query for reopening', async () => {
    const { editor, session } = setup()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Alpha' } })
    fireEvent.keyDown(editor.prosemirrorView.dom, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('searchbox')).toBeNull())
    expect(session.read()).toMatchObject({ query: 'Alpha', open: false })
  })
})
