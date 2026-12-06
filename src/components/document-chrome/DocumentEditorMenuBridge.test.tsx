import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentEditorMenuBridge } from './DocumentEditorMenuBridge'
import type { ComponentProps } from 'react'

vi.mock('../../lib/telemetry', () => ({ trackEvent: vi.fn() }))
type Props = ComponentProps<typeof DocumentEditorMenuBridge>
function fixture() {
  const editor = { isEditable: true, focus: vi.fn(), toggleStyles: vi.fn(), removeStyles: vi.fn(), getActiveStyles: () => ({ bold: true }), getTextCursorPosition: () => ({ block: { id: 'one', type: 'paragraph' } }), getBlock: () => ({ id: 'one', type: 'paragraph' }), updateBlock: vi.fn(), getSelectedLinkUrl: () => '', prosemirrorState: { selection: { from: 1, to: 4 }, doc: { eq: () => true }, tr: { setSelection: vi.fn().mockReturnThis(), removeMark: vi.fn().mockReturnThis(), setStoredMarks: vi.fn().mockReturnThis() } }, prosemirrorView: { dispatch: vi.fn() }, createLink: vi.fn() }
  const commandRef = { current: null } as NonNullable<Props['editorMenuCommandRef']>
  const state: Props['state'] = { rich: true, source: false, sourceAvailable: true, outline: false, outlineAvailable: true, diff: false, exportAvailable: true }
  return { editor, commandRef, state }
}
describe('editor menu actions', () => {
  it('formats the active editor and converts the focused block', () => {
    const { editor, commandRef, state } = fixture()
    render(<DocumentEditorMenuBridge editor={editor as unknown as Props['editor']} state={state} editorMenuCommandRef={commandRef} />)
    act(() => commandRef.current?.('bold'))
    expect(editor.toggleStyles).toHaveBeenCalledWith({ bold: true })
    act(() => commandRef.current?.('heading-2'))
    expect(editor.updateBlock).toHaveBeenCalledWith('one', { type: 'heading', props: { level: 2 } })
  })
  it('clears all selected inline marks including mixed formatting', () => {
    const { editor, commandRef, state } = fixture()
    render(<DocumentEditorMenuBridge editor={editor as unknown as Props['editor']} state={state} editorMenuCommandRef={commandRef} />)
    act(() => commandRef.current?.('clear'))
    expect(editor.prosemirrorState.tr.removeMark).toHaveBeenCalledWith(1, 4)
    expect(editor.prosemirrorState.tr.setStoredMarks).toHaveBeenCalledWith([])
  })
  it('does not format source or read-only documents', () => {
    const { editor, commandRef, state } = fixture()
    render(<DocumentEditorMenuBridge editor={editor as unknown as Props['editor']} state={{ ...state, rich: false }} editorMenuCommandRef={commandRef} />)
    act(() => commandRef.current?.('bold'))
    expect(editor.toggleStyles).not.toHaveBeenCalled()
  })
  it('inserts a link into the captured selection through a mouse-accessible dialog', () => {
    const { editor, commandRef, state } = fixture()
    render(<DocumentEditorMenuBridge editor={editor as unknown as Props['editor']} state={state} editorMenuCommandRef={commandRef} />)
    act(() => commandRef.current?.('link'))
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), { target: { value: 'https://example.org' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save', exact: true }))
    expect(editor.createLink).toHaveBeenCalledWith('https://example.org')
    expect(editor.prosemirrorState.tr.setSelection).toHaveBeenCalledWith(editor.prosemirrorState.selection)
  })
})
