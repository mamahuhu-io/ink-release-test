import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useDiagramVisibility } from './useDiagramVisibility'

afterEach(() => vi.unstubAllGlobals())
it('defers offscreen diagrams and observes only until unmount', () => {
  let notify: IntersectionObserverCallback | undefined
  let target: Element | undefined
  const unobserve = vi.fn()
  const disconnect = vi.fn()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { notify = callback }
    observe(node: Element) { target = node }
    unobserve = unobserve
    disconnect = disconnect
  })
  // The ref is installed before the passive effect, as a mounted figure would be.
  const host = document.createElement('figure')
  const { result, unmount } = renderHook(() => {
    const state = useDiagramVisibility()
    state.ref.current = host
    return state
  })
  expect(result.current.visible).toBe(false)
  act(() => notify?.([{ target, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
  expect(result.current.visible).toBe(true)
  unmount()
  expect(unobserve).toHaveBeenCalledWith(host)
  expect(disconnect).toHaveBeenCalledOnce()
})
