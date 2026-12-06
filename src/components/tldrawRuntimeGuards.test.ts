import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box, type TLEventInfo } from 'tldraw'
import { installWhiteboardRuntimeGuards } from './tldrawRuntimeGuards'

function setDocumentZoom(zoom: string) {
  const style = document.documentElement.style
  const original = style.getPropertyValue.bind(style)
  vi.spyOn(style, 'getPropertyValue').mockImplementation((property) =>
    property === 'zoom' ? zoom : original(property))
}

function runtimeFixture() {
  const ancestor = document.createElement('section')
  const container = document.createElement('div')
  const canvas = document.createElement('div')
  container.tabIndex = 0
  canvas.className = 'tl-canvas'
  container.append(canvas)
  ancestor.append(container)
  document.body.append(ancestor)
  const rect = vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 250, y: 375, width: 750, height: 500 }),
  )
  const update = vi.fn<(bounds: Box | HTMLElement, center?: boolean) => void>()
  const dispatch = vi.fn<(info: TLEventInfo) => void>()
  let focused = false
  const focus = vi.fn<(options: { focusContainer: boolean }) => void>(() => { focused = true })
  const editor = {
    getContainer: () => container,
    getIsFocused: () => focused,
    focus,
    updateViewportScreenBounds: update,
    dispatch,
  }
  const denied = vi.fn()
  const cleanup = installWhiteboardRuntimeGuards(editor, { onPlatformPermissionDenied: denied })
  return { ancestor, container, canvas, rect, update, dispatch, focus, editor, denied, cleanup }
}

describe('embedded whiteboard runtime guards', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    document.documentElement.style.removeProperty('zoom')
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('refreshes the zoom-adjusted viewport immediately after ancestor scroll', () => {
    setDocumentZoom('125%')
    const board = runtimeFixture()
    expect(board.update).toHaveBeenLastCalledWith(new Box(200, 300, 600, 400), undefined)
    board.rect.mockReturnValue(DOMRect.fromRect({ x: 250, y: 125, width: 750, height: 500 }))
    board.ancestor.dispatchEvent(new Event('scroll'))
    expect(board.update).toHaveBeenLastCalledWith(new Box(200, 100, 600, 400), undefined)
    board.cleanup()
  })

  it('sets Editor focus before DOM focus on the first pointerdown, without mount autofocus', () => {
    const outside = document.createElement('input')
    document.body.append(outside)
    outside.focus()
    const board = runtimeFixture()
    const focus = vi.spyOn(board.container, 'focus')
    expect(board.focus).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(outside)
    board.canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(board.focus).toHaveBeenCalledWith({ focusContainer: false })
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(board.focus.mock.invocationCallOrder[0]).toBeLessThan(focus.mock.invocationCallOrder[0])
    expect(document.activeElement).toBe(board.container)
    board.cleanup()
  })
  it.each(['window', 'document', 'container'] as const)('refreshes on %s scroll without allocating scheduled work', (target) => {
    const board = runtimeFixture()
    const timers = vi.getTimerCount()
    const scrollTarget = target === 'window' ? window : target === 'document' ? document : board.container
    board.update.mockClear()
    scrollTarget.dispatchEvent(new Event('scroll'))
    expect(board.update).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(timers)
    board.cleanup()
  })

  it('ignores unrelated scroll and removes all listeners and scheduled updates on unmount', () => {
    const board = runtimeFixture()
    const unrelated = document.createElement('section')
    document.body.append(unrelated)
    board.update.mockClear()
    unrelated.dispatchEvent(new Event('scroll'))
    expect(board.update).not.toHaveBeenCalled()
    board.cleanup()
    board.ancestor.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('ink:zoom-change'))
    board.canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    vi.runAllTimers()
    expect(board.update).not.toHaveBeenCalled()
    expect(board.focus).not.toHaveBeenCalled()
    const bounds = new Box(1, 2, 3, 4)
    board.editor.updateViewportScreenBounds(bounds, true)
    expect(board.update).toHaveBeenLastCalledWith(bounds, true)
    const cancel: TLEventInfo = { type: 'misc', name: 'cancel' }
    board.editor.dispatch(cancel)
    expect(board.dispatch).toHaveBeenCalledWith(cancel)
  })

  it('preserves a focused inner input and avoids redundant Editor focus on subsequent pointers', () => {
    const board = runtimeFixture()
    const input = document.createElement('input')
    board.container.append(input)
    input.focus()
    const focus = vi.spyOn(board.container, 'focus')
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(board.focus).toHaveBeenCalledTimes(1)
    expect(focus).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(input)
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(board.focus).toHaveBeenCalledTimes(1)
    board.cleanup()
  })

  it('retains zoom change refresh, direct Box bounds, and coordinate metadata', () => {
    setDocumentZoom('125%')
    const board = runtimeFixture()
    board.update.mockClear()
    window.dispatchEvent(new Event('ink:zoom-change'))
    expect(board.update).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    expect(board.update.mock.calls.length).toBeGreaterThan(1)
    const box = new Box(1, 2, 3, 4)
    board.editor.updateViewportScreenBounds(box, true)
    expect(board.update).toHaveBeenLastCalledWith(box, true)
    const wheel: TLEventInfo = {
      type: 'wheel', name: 'wheel', point: { x: 250, y: 125, z: 0.5 },
      delta: { x: 1, y: 2, z: 3 }, shiftKey: false, altKey: false, ctrlKey: true, metaKey: false, accelKey: true,
    }
    board.editor.dispatch(wheel)
    expect(board.dispatch).toHaveBeenLastCalledWith({ ...wheel, point: { x: 200, y: 100, z: 0.5 } })
    board.cleanup()
    board.editor.dispatch(wheel)
    expect(board.dispatch).toHaveBeenLastCalledWith(wheel)
  })

  it('bridges WebKit masks for existing and added icons and disconnects on cleanup', async () => {
    const board = runtimeFixture()
    const icon = document.createElement('span')
    icon.className = 'tlui-icon'
    icon.style.setProperty('mask', 'url(icon.svg) center / contain')
    const setProperty = vi.spyOn(icon.style, 'setProperty')
    const removeProperty = vi.spyOn(icon.style, 'removeProperty')
    board.container.append(icon)
    await Promise.resolve()
    expect(setProperty).toHaveBeenCalledWith('-webkit-mask', icon.style.getPropertyValue('mask'))
    icon.style.removeProperty('mask')
    await Promise.resolve()
    expect(removeProperty).toHaveBeenCalledWith('-webkit-mask')
    board.cleanup()
    setProperty.mockClear()
    icon.style.setProperty('mask', 'url(other.svg)')
    await Promise.resolve()
    expect(setProperty).toHaveBeenCalledTimes(1)
    expect(setProperty).toHaveBeenLastCalledWith('mask', 'url(other.svg)')
  })

})
