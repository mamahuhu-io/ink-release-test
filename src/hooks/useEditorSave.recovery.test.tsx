import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AUTO_SAVE_DEBOUNCE_MS, useEditorSave } from './useEditorSave'

const write = vi.hoisted(() => vi.fn().mockResolvedValue(null))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: write, updateMockContent: vi.fn() }))
beforeEach(() => { vi.useFakeTimers(); write.mockReset().mockResolvedValue(null) })
afterEach(() => { vi.useRealTimers() })
const snapshot = { path: '/docs/original.md', content: 'recovered pending' }
function setup() {
  return renderHook(() => useEditorSave({
    updateDocumentContent: vi.fn(), setTabs: vi.fn(), setToastMessage: vi.fn(),
  }))
}
it('consumes only the recovered pending snapshot before timer, navigation and exit saves', async () => {
  const { result } = setup()
  act(() => { result.current.handleContentChange(snapshot.path, snapshot.content) })
  act(() => { expect(result.current.completeRecoveredContent(snapshot)).toBe(true) })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(AUTO_SAVE_DEBOUNCE_MS)
    await result.current.savePendingForPath(snapshot.path)
    await result.current.handleSave()
    await result.current.savePending()
  })
  expect(write).not.toHaveBeenCalled()
})
it.each([
  ['/docs/original.md', 'newer edit', false],
  ['/docs/other.md', 'unrelated edit', true],
] as const)('preserves nonmatching pending content for %s', async (path, content, accepted) => {
  const { result } = setup()
  act(() => { result.current.handleContentChange(path, content) })
  act(() => { expect(result.current.completeRecoveredContent(snapshot)).toBe(accepted) })
  await act(async () => { await result.current.savePending() })
  expect(write).toHaveBeenCalledWith('save_document_source', { path, content })
})
it('does not consume a snapshot while its original write is still in flight', async () => {
  let finish: (value: null) => void = () => {}
  write.mockImplementationOnce(() => new Promise<null>(resolve => { finish = resolve }))
  const { result } = setup()
  act(() => { result.current.handleContentChange(snapshot.path, snapshot.content) })
  let save: Promise<boolean> = Promise.resolve(false)
  act(() => { save = result.current.savePending() })
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  act(() => { expect(result.current.completeRecoveredContent(snapshot)).toBe(false) })
  await act(async () => { finish(null); await save })
})
