import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { WikilinkChatInput } from './WikilinkChatInput'



import type { FileEntry } from '../types'

type NativeDropPayload = {
  type: string
  paths: string[]
  position: { x: number; y: number }
}
type NativeDropHandler = (event: { payload: NativeDropPayload }) => void
const nativeDropState = vi.hoisted(() => ({
  tauriMode: false,
  handlers: {} as Record<string, NativeDropHandler | undefined>,
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => nativeDropState.tauriMode,
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    onDragDropEvent: vi.fn((handler: NativeDropHandler) => {
      nativeDropState.handlers['native-drag-drop'] = handler
      return Promise.resolve(() => {
        delete nativeDropState.handlers['native-drag-drop']
      })
    }),
  }),
}))

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/vault/note/test.md',
  filename: 'test.md',
  title: 'Test Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  owner: null,
  cadence: null,
  archived: false,
  modifiedAt: 1700000000,
  createdAt: 1700000000,
  fileSize: 100,
  snippet: '',
  wordCount: 0,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  outgoingLinks: [],
  ...overrides,
})

const entries: FileEntry[] = [
  makeEntry({ path: '/vault/alpha.md', title: 'Alpha', filename: 'alpha.md', isA: 'Project' }),
  makeEntry({ path: '/vault/beta.md', title: 'Beta', filename: 'beta.md', isA: 'Person', aliases: ['BLT'] }),
  makeEntry({ path: '/vault/gamma.md', title: 'Gamma', filename: 'gamma.md' }),
]

function Controlled({
  onSend,
  onUnsupportedPaste,
  disabled = false,
  placeholder,
  onDraftChange,
}: {
  onSend?: (text: string, refs: Array<{ title: string; path: string; type: string | null }>) => void
  onUnsupportedPaste?: (message: string) => void
  disabled?: boolean
  placeholder?: string
  onDraftChange?: (value: string) => void
}) {
  const [value, setValue] = useState('')
  const handleChange = (nextValue: string) => {
    onDraftChange?.(nextValue)
    setValue(nextValue)
  }

  return (
    <WikilinkChatInput
      entries={entries}
      value={value}
      onChange={handleChange}
      onSend={onSend ?? vi.fn()}
      onUnsupportedPaste={onUnsupportedPaste}
      disabled={disabled}
      placeholder={placeholder}
    />
  )
}

function setSelection(editor: HTMLElement, offset: number) {
  const selection = window.getSelection()
  if (!selection) return

  const targetNode = editor.firstChild ?? editor
  const safeOffset = targetNode.nodeType === Node.TEXT_NODE
    ? Math.min(offset, targetNode.textContent?.length ?? 0)
    : Math.min(offset, targetNode.childNodes.length)

  const range = document.createRange()
  range.setStart(targetNode, safeOffset)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

function updateEditorText(text: string) {
  const editor = screen.getByTestId('agent-input')
  editor.focus()
  fireEvent.focus(editor)
  editor.textContent = text
  setSelection(editor, text.length)
  fireEvent.input(editor)
}

async function waitForCompositionFlush() {
  await act(async () => {
    await Promise.resolve()
  })
}

function fireComposingKeyDown(editor: HTMLElement, key: string) {
  const event = createEvent.keyDown(editor, {
    key,
    keyCode: 229,
    which: 229,
  })

  Object.defineProperty(event, 'isComposing', {
    configurable: true,
    value: true,
  })

  fireEvent(editor, event)
}

function resetNativeDropState() {
  nativeDropState.tauriMode = false
  nativeDropState.handlers = {}
}

describe('WikilinkChatInput', () => {
  beforeEach(resetNativeDropState)
  afterEach(resetNativeDropState)

  it('does not hijack Enter while IME composition is active', async () => {
    const onDraftChange = vi.fn()
    const onSend = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} onSend={onSend} />)

    const editor = screen.getByTestId('agent-input')
    fireEvent.focus(editor)
    fireEvent.compositionStart(editor)
    editor.textContent = 'ni'
    setSelection(editor, 2)
    fireEvent.input(editor)

    expect(onDraftChange).not.toHaveBeenCalled()

    fireComposingKeyDown(editor, 'Enter')
    expect(onSend).not.toHaveBeenCalled()

    editor.textContent = '你'
    setSelection(editor, 1)
    fireEvent.compositionEnd(editor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenCalledWith('你')
    })
    expect(editor.textContent).toContain('你')
  })

  it('does not select wikilink suggestions while IME composition is active', () => {
    render(<Controlled />)
    updateEditorText('[[a')

    const editor = screen.getByTestId('agent-input')
    fireEvent.compositionStart(editor)
    fireComposingKeyDown(editor, 'Enter')

    expect(screen.queryByTestId('inline-wikilink-chip')).toBeNull()
    expect(screen.getByTestId('wikilink-menu').textContent).toContain('Alpha')
  })

  it('clears IME-injected stray text nodes after composition ends', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    const initialEditor = screen.getByTestId('agent-input')
    initialEditor.focus()

    fireEvent.compositionStart(initialEditor)
    initialEditor.appendChild(document.createTextNode('你'))
    fireEvent.input(initialEditor)
    fireEvent.compositionEnd(initialEditor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenCalledWith('你')
    })
    await waitFor(() => {
      const editor = screen.getByTestId('agent-input')
      expect(editor.textContent).toBe('你')
    })
  })

  it('does not duplicate syllables across consecutive IME compositions', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)

    const firstEditor = screen.getByTestId('agent-input')
    firstEditor.focus()
    fireEvent.compositionStart(firstEditor)
    firstEditor.appendChild(document.createTextNode('안'))
    fireEvent.input(firstEditor)
    fireEvent.compositionEnd(firstEditor)
    await waitForCompositionFlush()

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('안')
    })
    await waitFor(() => {
      expect(screen.getByTestId('agent-input').textContent).toBe('안')
    })

    const secondEditor = screen.getByTestId('agent-input')
    secondEditor.focus()
    fireEvent.compositionStart(secondEditor)
    secondEditor.appendChild(document.createTextNode('녕'))
    fireEvent.input(secondEditor)
    fireEvent.compositionEnd(secondEditor)
    await waitForCompositionFlush()

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('안녕')
    })
    expect(screen.getByTestId('agent-input').textContent).toBe('안녕')
  })

  it('lets Korean composition commit text reach the native input pipeline', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)

    const editor = screen.getByTestId('agent-input')
    editor.focus()

    fireEvent.compositionStart(editor)
    editor.textContent = '안녕하세'
    setSelection(editor, '안녕하세'.length)
    fireEvent.input(editor)
    fireEvent.compositionEnd(editor)

    const commitEvent = new Event('beforeinput', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperties(commitEvent, {
      data: { value: '요' },
      inputType: { value: 'insertText' },
      isComposing: { value: false },
    })

    fireEvent(editor, commitEvent)

    expect(commitEvent.defaultPrevented).toBe(false)
    expect(onDraftChange).not.toHaveBeenCalled()

    editor.textContent = '안녕하세요'
    setSelection(editor, '안녕하세요'.length)
    fireEvent.input(editor)
    await waitForCompositionFlush()

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('안녕하세요')
    })
    expect(screen.getByTestId('agent-input').textContent).toBe('안녕하세요')
  })

  it('lets late Korean composition commits use the native input pipeline after composition settles', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)

    const editor = screen.getByTestId('agent-input')
    editor.focus()

    fireEvent.compositionStart(editor)
    editor.textContent = '안녕하세'
    setSelection(editor, '안녕하세'.length)
    fireEvent.compositionEnd(editor)
    fireEvent.input(editor)
    await waitForCompositionFlush()

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('안녕하세')
    })

    const settledEditor = screen.getByTestId('agent-input')
    const commitEvent = new Event('beforeinput', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperties(commitEvent, {
      data: { value: '요' },
      inputType: { value: 'insertText' },
      isComposing: { value: false },
    })

    fireEvent(settledEditor, commitEvent)

    expect(commitEvent.defaultPrevented).toBe(false)

    settledEditor.textContent = '안녕하세요'
    setSelection(settledEditor, '안녕하세요'.length)
    fireEvent.input(settledEditor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('안녕하세요')
    })
    expect(screen.getByTestId('agent-input').textContent).toBe('안녕하세요')
  })

  it('does not steal focus back if it was moved elsewhere during composition end', async () => {
    const onDraftChange = vi.fn()
    render(
      <>
        <Controlled onDraftChange={onDraftChange} />
        <button type="button" data-testid="other-target">Other</button>
      </>,
    )
    const initialEditor = screen.getByTestId('agent-input')
    const otherTarget = screen.getByTestId('other-target')
    initialEditor.focus()

    fireEvent.compositionStart(initialEditor)
    initialEditor.appendChild(document.createTextNode('你'))
    fireEvent.input(initialEditor)

    otherTarget.focus()
    fireEvent.compositionEnd(initialEditor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenCalledWith('你')
    })
    expect(document.activeElement).toBe(otherTarget)
  })

  it('does not reset the DOM selection while IME composition is active', () => {
    const removeAllRanges = vi.spyOn(Selection.prototype, 'removeAllRanges')
    render(<Controlled />)
    const editor = screen.getByTestId('agent-input')
    editor.focus()

    fireEvent.compositionStart(editor)
    editor.appendChild(document.createTextNode('ni'))
    setSelection(editor, 2)

    removeAllRanges.mockClear()
    fireEvent.keyUp(editor)
    fireEvent.click(editor)
    fireEvent.mouseUp(editor)

    expect(removeAllRanges).not.toHaveBeenCalled()
    expect(editor.textContent).toContain('ni')

    removeAllRanges.mockRestore()
  })

  it('does not remount while Windows IME composition updates are active', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    const initialEditor = screen.getByTestId('agent-input')
    initialEditor.focus()

    fireEvent.compositionUpdate(initialEditor)
    initialEditor.textContent = 'ni'
    setSelection(initialEditor, 2)
    fireEvent.input(initialEditor)

    expect(onDraftChange).not.toHaveBeenCalled()
    expect(screen.getByTestId('agent-input')).toBe(initialEditor)

    initialEditor.textContent = '你'
    setSelection(initialEditor, 1)
    fireEvent.compositionEnd(initialEditor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenCalledWith('你')
    })
    expect(screen.getByTestId('agent-input').textContent).toBe('你')
  })

  it('lets committed composed characters reach the native input pipeline once', () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    const editor = screen.getByTestId('agent-input')
    editor.focus()

    const portugueseText = 'á é í ç ã õ'
    const accentedKey = createEvent.keyDown(editor, { key: 'á' })
    fireEvent(editor, accentedKey)
    expect(accentedKey.defaultPrevented).toBe(false)

    editor.textContent = portugueseText
    setSelection(editor, portugueseText.length)
    fireEvent.input(editor)
    expect(onDraftChange).toHaveBeenLastCalledWith(portugueseText)

    const updatedEditor = screen.getByTestId('agent-input')
    const cjkKey = createEvent.keyDown(updatedEditor, { key: '你' })
    fireEvent(updatedEditor, cjkKey)
    expect(cjkKey.defaultPrevented).toBe(false)

    updatedEditor.textContent = `${portugueseText}你`
    setSelection(updatedEditor, portugueseText.length + 1)
    fireEvent.input(updatedEditor)
    expect(onDraftChange).toHaveBeenLastCalledWith(`${portugueseText}你`)
  })
})
