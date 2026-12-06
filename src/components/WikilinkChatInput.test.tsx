import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

function clickFirstSuggestion() {
  const rows = screen.getByTestId('wikilink-menu').querySelectorAll('[class*="cursor-pointer"]')
  expect(rows.length).toBeGreaterThan(0)
  fireEvent.click(rows[0])
}

function resetNativeDropState() {
  nativeDropState.tauriMode = false
  nativeDropState.handlers = {}
}

describe('WikilinkChatInput', () => {
  beforeEach(resetNativeDropState)
  afterEach(resetNativeDropState)

  it('renders the placeholder overlay for an empty draft', () => {
    render(<Controlled placeholder="Ask something..." />)
    expect(screen.getByText('Ask something...')).toBeInTheDocument()
    expect(screen.getByTestId('agent-input')).toHaveAttribute('aria-placeholder', 'Ask something...')
  })

  it('calls onChange when the draft changes', () => {
    const onChange = vi.fn()
    render(
      <WikilinkChatInput entries={entries} value="" onChange={onChange} onSend={vi.fn()} />,
    )

    updateEditorText('hello')
    expect(onChange).toHaveBeenCalledWith('hello')
  })

  it('shows wikilink suggestions after typing [[', () => {
    render(<Controlled />)
    updateEditorText('[[a')

    const menu = screen.getByTestId('wikilink-menu')
    expect(menu.textContent).toContain('Alpha')
  })

  it('matches suggestions by alias', () => {
    render(<Controlled />)
    updateEditorText('[[BLT')

    expect(screen.getByTestId('wikilink-menu').textContent).toContain('Beta')
  })

  it('renders selected wikilinks inline instead of in a separate pill strip', () => {
    render(<Controlled />)
    updateEditorText('edit my [[alp')
    clickFirstSuggestion()

    expect(screen.queryByTestId('reference-pill')).toBeNull()
    expect(screen.getByTestId('inline-wikilink-chip')).toBeInTheDocument()
    expect(screen.getByTestId('agent-input').textContent).toContain('Alpha')
  })

  it('selects a suggestion with Enter before sending the draft', () => {
    const onSend = vi.fn()
    render(<Controlled onSend={onSend} />)
    updateEditorText('edit my [[alp')

    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter' })

    expect(screen.getByTestId('inline-wikilink-chip')).toBeInTheDocument()
    expect(onSend).not.toHaveBeenCalled()
  })

  it('remounts after native DOM input so React does not diff a mutated contentEditable tree', async () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    const initialEditor = screen.getByTestId('agent-input')
    initialEditor.focus()

    initialEditor.textContent = 'follow up after edit'
    setSelection(initialEditor, 'follow up after edit'.length)
    fireEvent.input(initialEditor)

    await waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith('follow up after edit')
    })

    const remountedEditor = screen.getByTestId('agent-input')
    expect(remountedEditor).not.toBe(initialEditor)
    expect(remountedEditor.textContent).toBe('follow up after edit')
    expect(document.activeElement).toBe(remountedEditor)
  })

  it('deletes an inline chip with a single Backspace', () => {
    render(<Controlled />)
    updateEditorText('edit my [[alp')
    clickFirstSuggestion()

    const editor = screen.getByTestId('agent-input')
    fireEvent.keyDown(editor, { key: 'Backspace' })

    expect(screen.queryByTestId('inline-wikilink-chip')).toBeNull()
  })

  it('handles Command+Backspace as a stable delete-to-line-start edit', () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    updateEditorText('first line\nsecond line')
    onDraftChange.mockClear()

    const editor = screen.getByTestId('agent-input')
    setSelection(editor, 'first line\nsecond'.length)
    const commandBackspace = createEvent.keyDown(editor, { key: 'Backspace', metaKey: true })
    fireEvent(editor, commandBackspace)

    expect(commandBackspace.defaultPrevented).toBe(true)
    expect(onDraftChange).toHaveBeenCalledWith('first line\n line')
    expect(screen.getByTestId('agent-input')).toHaveFocus()
  })

  it('lets non-Command modified delete shortcuts reach the browser editor pipeline', () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)
    updateEditorText('delete the previous words')
    onDraftChange.mockClear()

    const editor = screen.getByTestId('agent-input')
    const optionBackspace = createEvent.keyDown(editor, { key: 'Backspace', altKey: true })
    fireEvent(editor, optionBackspace)
    const controlDelete = createEvent.keyDown(editor, { key: 'Delete', ctrlKey: true })
    fireEvent(editor, controlDelete)

    expect(optionBackspace.defaultPrevented).toBe(false)
    expect(controlDelete.defaultPrevented).toBe(false)
    expect(onDraftChange).not.toHaveBeenCalled()
  })

  it('submits serialized wikilink text and resolved references', () => {
    const onSend = vi.fn()
    render(<Controlled onSend={onSend} />)

    updateEditorText('edit my [[alpha]] essay')
    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter' })

    expect(onSend).toHaveBeenCalledWith('edit my [[alpha]] essay', [
      { title: 'Alpha', path: '/vault/alpha.md', type: 'Project' },
    ])
  })

  it('does not send on Shift+Enter', () => {
    const onSend = vi.fn()
    render(<Controlled onSend={onSend} />)

    updateEditorText('hello')
    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter', shiftKey: true })

    expect(onSend).not.toHaveBeenCalled()
  })

  it('inserts one controlled newline on Shift+Enter without duplicating the draft', () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)

    updateEditorText('first line')
    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter', shiftKey: true })

    expect(onDraftChange).toHaveBeenLastCalledWith('first line\n')
    expect(screen.getByTestId('agent-input').textContent).toBe('first line\n')

    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter', shiftKey: true })

    expect(onDraftChange).toHaveBeenLastCalledWith('first line\n\n')
    expect(screen.getByTestId('agent-input').textContent).toBe('first line\n\n')
  })

  it('keeps a long draft anchored when Ctrl+Enter inserts a line break', () => {
    const onDraftChange = vi.fn()
    const onSend = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} onSend={onSend} />)

    const longDraft = Array.from({ length: 24 }, (_, index) => `line ${index + 1}`).join('\n')
    updateEditorText(longDraft)
    const editor = screen.getByTestId('agent-input')
    editor.scrollTop = 72
    onDraftChange.mockClear()

    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })

    const remountedEditor = screen.getByTestId('agent-input')
    expect(onSend).not.toHaveBeenCalled()
    expect(onDraftChange).toHaveBeenLastCalledWith(`${longDraft}\n`)
    expect(remountedEditor).not.toBe(editor)
    expect(remountedEditor.scrollTop).toBe(72)
    expect(remountedEditor).toHaveFocus()
  })

  it('inserts one controlled newline from native insertLineBreak beforeinput', () => {
    const onDraftChange = vi.fn()
    render(<Controlled onDraftChange={onDraftChange} />)

    updateEditorText('first line')
    const editor = screen.getByTestId('agent-input')
    const beforeInputEvent = new Event('beforeinput', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(beforeInputEvent, 'inputType', {
      value: 'insertLineBreak',
    })

    fireEvent(editor, beforeInputEvent)

    expect(beforeInputEvent.defaultPrevented).toBe(true)
    expect(onDraftChange).toHaveBeenLastCalledWith('first line\n')
    expect(screen.getByTestId('agent-input').textContent).toBe('first line\n')
  })

  it('submits a multi-line draft with normal Enter after Shift+Enter', () => {
    const onSend = vi.fn()
    render(<Controlled onSend={onSend} />)

    updateEditorText('first line')
    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter', shiftKey: true })

    const editor = screen.getByTestId('agent-input')
    editor.textContent = 'first line\nsecond line'
    setSelection(editor, 'first line\nsecond line'.length)
    fireEvent.input(editor)
    fireEvent.keyDown(screen.getByTestId('agent-input'), { key: 'Enter' })

    expect(onSend).toHaveBeenCalledWith('first line\nsecond line', [])
  })

  it('marks the editor disabled when disabled is true', () => {
    render(<Controlled disabled />)

    const editor = screen.getByTestId('agent-input')
    expect(editor).toHaveAttribute('contenteditable', 'false')
    expect(editor).toHaveAttribute('aria-disabled', 'true')
  })
})
