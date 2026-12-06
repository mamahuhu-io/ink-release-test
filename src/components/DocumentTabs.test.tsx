import { fireEvent, render, screen } from '@testing-library/react'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentTabs } from './DocumentTabs'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const { invoke, startDragging } = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue(undefined),
  startDragging: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ startDragging }) }))

const tabs = ['one', 'two'].map(name => ({ entry: normalizeFileEntry({ path: `/docs/${name}.md`, filename: `${name}.md` }), content: `# ${name}` }))

function setup(openTabs = tabs) {
  const onSelect = vi.fn(), onClose = vi.fn(), onReorder = vi.fn(), onCreate = vi.fn()
  render(<DocumentTabs tabs={openTabs} activePath="/docs/one.md" onSelect={onSelect} onClose={onClose} onReorder={onReorder} onCreate={onCreate} getStatus={() => 'unsaved'} locale="en" />)
  return { onSelect, onClose, onReorder, onCreate }
}

describe('document tab controls', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([true, false])('moves and double-clicks the background with open tabs: %s', hasTabs => {
    setup(hasTabs ? tabs : [])
    const background = screen.getByRole('tablist').parentElement
    assert.isNotNull(background, 'Document tab list must have a background container')
    fireEvent.mouseDown(background, { button: 0, detail: 1 })
    fireEvent.mouseDown(background, { button: 0, detail: 2 })
    expect(startDragging).toHaveBeenCalledOnce()
    expect(invoke).toHaveBeenCalledExactlyOnceWith('perform_current_window_titlebar_double_click')
  })

  it('keeps tab padding and controls out of native window gestures', () => {
    setup()
    const tab = screen.getByRole('tab', { name: /one.md/ })
    const padding = tab.parentElement
    assert.isNotNull(padding, 'Document tab must have a padding container')
    const targets = [tab, padding, screen.getByRole('button', { name: 'Close tab one.md' }), screen.getByRole('button', { name: 'New document' })]
    for (const target of targets) {
      fireEvent.mouseDown(target, { button: 0, detail: 1 })
      fireEvent.mouseDown(target, { button: 0, detail: 2 })
    }
    expect(startDragging).not.toHaveBeenCalled()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('selects and closes a specific document using mouse controls', () => {
    const actions = setup()
    fireEvent.click(screen.getByRole('tab', { name: /two.md/ }))
    expect(actions.onSelect).toHaveBeenCalledWith('/docs/two.md')
    fireEvent.click(screen.getByRole('button', { name: 'Close tab one.md' }))
    expect(actions.onClose).toHaveBeenCalledWith('/docs/one.md')
    fireEvent.click(screen.getByRole('button', { name: 'New document' }))
    expect(actions.onCreate).toHaveBeenCalledOnce()
    expect(actions.onCreate).toHaveBeenCalledWith()
  })

  it('routes close and cycle shortcuts to the active document', () => {
    const actions = setup()
    fireEvent.keyDown(window, { code: 'KeyW', metaKey: true })
    expect(actions.onClose).toHaveBeenCalledWith('/docs/one.md')
    fireEvent.keyDown(window, { code: 'Tab', ctrlKey: true })
    expect(actions.onSelect).toHaveBeenCalledWith('/docs/two.md')
  })

  it('reorders tabs through drag and drop without editing their contents', () => {
    const actions = setup()
    const source = screen.getByRole('tab', { name: /two.md/ }).parentElement
    const target = screen.getByRole('tab', { name: /one.md/ }).parentElement
    assert.isNotNull(source, 'Source document tab must have a drag container')
    assert.isNotNull(target, 'Target document tab must have a drag container')
    const dataTransfer = { setData: vi.fn(), effectAllowed: 'none' }
    fireEvent.dragStart(source, { dataTransfer })
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', '/docs/two.md')
    expect(dataTransfer.effectAllowed).toBe('move')
    fireEvent.drop(target)
    expect(actions.onReorder).toHaveBeenCalledWith(['/docs/two.md', '/docs/one.md'])
  })

  it('distinguishes same-name documents by their nearest different directory', () => {
    setup(['work', 'personal'].map(folder => ({
      entry: normalizeFileEntry({ path: `/${folder}/notes/plan.md`, filename: 'plan.md' }), content: '',
    })))
    expect(screen.getByRole('tab', { name: /plan.md.*work\/notes/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /plan.md.*personal\/notes/ })).toBeInTheDocument()
  })

  it('opens file actions for a background tab without switching documents', () => {
    const actions = setup()
    fireEvent.contextMenu(screen.getByRole('tab', { name: /two.md/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close tab' }))
    expect(actions.onClose).toHaveBeenCalledWith('/docs/two.md')
    expect(actions.onSelect).not.toHaveBeenCalled()
  })
})
