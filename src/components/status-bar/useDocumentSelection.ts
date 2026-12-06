import { useEffect, useState, type RefObject } from 'react'
import { EditorView } from '@codemirror/view'

/** Read CodeMirror's model: DOM selections can omit offscreen lines. */
export function readDocumentSelection(root: HTMLElement): string {
  const raw = root.querySelector<HTMLElement>('.cm-content')
  if (raw) {
    const view = EditorView.findFromDOM(raw)
    if (!view) return ''
    return view.state.selection.ranges
      .filter(range => !range.empty)
      .map(range => view.state.doc.sliceString(range.from, range.to))
      .join('\n')
  }
  const selection = root.ownerDocument.getSelection()
  if (!selection || selection.isCollapsed) return ''
  const editor = root.querySelector('.tiptap')
  if (!editor?.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return ''
  return selection.toString()
}

export function useDocumentSelection(rootRef: RefObject<HTMLDivElement | null>): string {
  const [text, setText] = useState('')
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let frame = 0
    let preserve = false
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!preserve) setText(root.contains(document.activeElement) ? readDocumentSelection(root) : '')
      })
    }
    const pointer = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      preserve = Boolean(target.closest('[data-document-statistics]'))
      if (!preserve && !root.contains(target)) setText('')
    }
    const focus = (event: FocusEvent) => {
      const target = event.target
      preserve = target instanceof Element && Boolean(target.closest('[data-document-statistics]'))
      update()
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('pointerdown', pointer, true)
    document.addEventListener('focusin', focus)
    root.addEventListener('keyup', update)
    root.addEventListener('mouseup', update)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('pointerdown', pointer, true)
      document.removeEventListener('focusin', focus)
      root.removeEventListener('keyup', update)
      root.removeEventListener('mouseup', update)
    }
  }, [rootRef])
  return text
}
