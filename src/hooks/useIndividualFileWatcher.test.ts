import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useIndividualFileWatcher } from './useIndividualFileWatcher'

const native = vi.hoisted(() => ({
  invoke: vi.fn(async () => undefined),
  stop: vi.fn(),
  deliver: vi.fn<(event: { payload: string[] }) => void>(),
}))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: native.invoke }))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (_name, callback) => { native.deliver = callback; return native.stop }),
}))
beforeEach(() => vi.clearAllMocks())

it('subscribes only open paths and serializes replacement and cleanup', async () => {
  const refresh = vi.fn(async () => {})
  const { rerender, unmount } = renderHook(({ paths }) => useIndividualFileWatcher(paths, refresh), {
    initialProps: { paths: ['/outside/a.md'] },
  })
  await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('watch_individual_documents', { paths: ['/outside/a.md'] }))
  await act(async () => native.deliver({ payload: ['/outside/private.md', '/outside/a.md'] }))
  expect(refresh).toHaveBeenCalledExactlyOnceWith(['/outside/a.md'])
  rerender({ paths: ['/outside/b.md'] })
  await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('watch_individual_documents', { paths: ['/outside/b.md'] }))
  unmount()
  await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('watch_individual_documents', { paths: [] }))
  expect(native.stop).toHaveBeenCalledTimes(2)
})

it('does not resubscribe when only tab content changes', async () => {
  const refresh = vi.fn(async () => {})
  const { rerender } = renderHook(() => useIndividualFileWatcher(['/outside/a.md'], refresh))
  await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(1))
  rerender()
  expect(native.invoke).toHaveBeenCalledTimes(1)
})
