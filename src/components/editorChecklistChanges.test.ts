import { BlockNoteEditor } from '@blocknote/core'
import { describe, expect, it } from 'vitest'
import { observeEditorChecklistChanges } from './editorChecklistChanges'
import { blocksToMarkdownDirect } from '../utils/blockNoteDirectMarkdown'

function checkboxIn(container: HTMLElement): HTMLInputElement {
  const checkbox = container.querySelector('input[type="checkbox"]')
  if (!(checkbox instanceof HTMLInputElement)) throw new Error('Missing checklist checkbox')
  return checkbox
}

function checklistDocument(id: string) {
  return [{ id, type: 'checkListItem' as const, props: { checked: false }, content: 'Toggle me' }]
}

function withChecklistEditor(run: (editor: BlockNoteEditor, host: HTMLDivElement, stop: () => void) => void) {
  const editor = BlockNoteEditor.create({ initialContent: checklistDocument('original-block') })
  const host = document.createElement('div')
  document.body.append(host)
  editor.mount(host)
  const stop = observeEditorChecklistChanges(host, editor)
  try { run(editor, host, stop) }
  finally { stop(); editor._tiptapEditor.destroy(); host.remove() }
}

describe('checklist changes after document replacement', () => {
  it('writes the current block after same-content replacement changes block identity', () => {
    withChecklistEditor((editor, host) => {
      editor.replaceBlocks(editor.document, checklistDocument('reloaded-block'))
      checkboxIn(host).click()
      expect(editor.getBlock('reloaded-block')).toMatchObject({ props: { checked: true } })
      expect(blocksToMarkdownDirect(editor.document).markdown).toContain('- [x] Toggle me')
      checkboxIn(host).click()
      expect(editor.getBlock('reloaded-block')).toMatchObject({ props: { checked: false } })
    })
  })

  it('does not let a detached checkbox change a later document with a reused block ID', () => {
    withChecklistEditor((editor, host) => {
      const oldCheckbox = checkboxIn(host)
      editor.replaceBlocks(editor.document, [{ id: 'other', type: 'paragraph', content: 'Other document' }])
      editor.replaceBlocks(editor.document, checklistDocument('original-block'))
      expect(oldCheckbox.isConnected).toBe(false)
      oldCheckbox.checked = true
      oldCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
      expect(editor.getBlock('original-block')).toMatchObject({ props: { checked: false } })
    })
  })
  it('ignores an old checkbox even after its ancestors are removed', () => {
    withChecklistEditor((editor, host) => {
      const oldCheckbox = checkboxIn(host)
      editor.replaceBlocks(editor.document, [{ id: 'other', type: 'paragraph', content: 'Other document' }])
      editor.replaceBlocks(editor.document, checklistDocument('original-block'))
      oldCheckbox.remove()
      oldCheckbox.checked = true
      oldCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
      expect(editor.getBlock('original-block')).toMatchObject({ props: { checked: false } })
    })
  })

  it('keeps old detached events inert after the observer is disposed', () => {
    withChecklistEditor((editor, host, stop) => {
      const oldCheckbox = checkboxIn(host)
      stop()
      editor.replaceBlocks(editor.document, [{ id: 'other', type: 'paragraph', content: 'Other document' }])
      editor.replaceBlocks(editor.document, checklistDocument('original-block'))
      oldCheckbox.checked = true
      oldCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
      expect(editor.getBlock('original-block')).toMatchObject({ props: { checked: false } })
    })
  })

})
