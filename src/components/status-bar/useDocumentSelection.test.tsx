import { useRef } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDocumentSelection } from './useDocumentSelection'
import { Button } from '../ui/button'

function SelectionHarness() {
  const ref = useRef<HTMLDivElement>(null)
  const text = useDocumentSelection(ref)
  return <>
    <div ref={ref}><div className="tiptap" contentEditable suppressContentEditableWarning data-testid="editor">hello world</div></div>
    <Button data-document-statistics>Statistics</Button>
    <Button>Outside</Button>
    <output data-testid="selection">{text}</output>
  </>
}

async function selectHello() {
  const editor = screen.getByTestId('editor')
  act(() => {
    editor.focus()
    const range = document.createRange()
    range.setStart(editor.firstChild!, 0)
    range.setEnd(editor.firstChild!, 5)
    document.getSelection()?.removeAllRanges()
    document.getSelection()?.addRange(range)
    fireEvent(document, new Event('selectionchange'))
  })
  await waitFor(() => expect(screen.getByTestId('selection')).toHaveTextContent('hello'))
}

describe('document selection', () => {
  it('preserves selected text when keyboard focus enters statistics', async () => {
    render(<SelectionHarness />)
    await selectHello()
    act(() => {
      screen.getByRole('button', { name: 'Statistics' }).focus()
      document.getSelection()?.removeAllRanges()
      fireEvent(document, new Event('selectionchange'))
    })
    await new Promise(resolve => requestAnimationFrame(resolve))
    expect(screen.getByTestId('selection')).toHaveTextContent('hello')
  })

  it('clears statistics when a different surface receives focus', async () => {
    render(<SelectionHarness />)
    await selectHello()
    act(() => screen.getByRole('button', { name: 'Outside' }).focus())
    await waitFor(() => expect(screen.getByTestId('selection')).toBeEmptyDOMElement())
  })
})
