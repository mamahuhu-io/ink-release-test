import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleAppKeyboardEvent, type KeyboardActions } from './appKeyboardShortcuts'

function commandPaletteActions(): KeyboardActions {
  return {
    onCommandPalette: vi.fn(),
    onEditorMenuCommand: vi.fn(),
  } as unknown as KeyboardActions
}

function commandKEvent(): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key: 'k',
    metaKey: true,
  })
}

function selectEditorText(editor: HTMLElement): void {
  const text = document.createTextNode('selected label')
  editor.appendChild(text)
  const range = document.createRange()
  range.setStart(text, 0)
  range.setEnd(text, text.length)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}

describe('app keyboard link shortcut ownership', () => {
  afterEach(() => {
    window.getSelection()?.removeAllRanges()
    document.body.replaceChildren()
  })

  it('lets the rich editor handle Cmd+K while text is selected', () => {
    const editor = document.createElement('div')
    editor.className = 'bn-editor'
    editor.setAttribute('contenteditable', 'true')
    editor.tabIndex = 0
    document.body.appendChild(editor)
    editor.focus()
    selectEditorText(editor)
    const createLink = document.createElement('button')
    createLink.dataset.test = 'createLink'
    document.body.appendChild(createLink)
    const actions = commandPaletteActions()
    const event = commandKEvent()

    expect(document.activeElement).toBe(editor)
    expect(window.getSelection()?.isCollapsed).toBe(false)
    handleAppKeyboardEvent(actions, event)

    expect(actions.onCommandPalette).not.toHaveBeenCalled()
    expect(actions.onEditorMenuCommand).toHaveBeenCalledWith('link')
    expect(event.defaultPrevented).toBe(true)
  })

  it('does not open the command palette for Cmd+K outside the editor', () => {
    const target = document.createElement('div')
    document.body.appendChild(target)
    const actions = commandPaletteActions()
    const event = commandKEvent()

    handleAppKeyboardEvent(actions, event)

    expect(actions.onCommandPalette).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })
})
