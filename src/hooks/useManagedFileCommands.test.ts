import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useManagedFileCommands } from './useManagedFileCommands'
import type { DraftWorkspace } from './useDraftWorkspace'
import type { FileEntry } from '../types'
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))

function setup(kind: 'draft' | 'file') {
  const entry = { path: '/chosen/saved.md', filename: 'saved.md' } as FileEntry
  const drafts = { active: { kind, id: 'owned', entry }, save: vi.fn(async () => {}), close: vi.fn(async () => { drafts.active = null as unknown as typeof drafts.active }), report: vi.fn() } as unknown as DraftWorkspace
  const path = { current: null as string | null }
  const open = vi.fn(async (file: FileEntry) => { path.current = file.path })
  const execute = vi.fn()
  const hook = renderHook(() => useManagedFileCommands({ drafts, open, activePath: path, settle: async () => {} }))
  return { ...hook, drafts, open, execute, path }
}
it('does not convert a pathless draft or suggested directory into a file capability', async () => {
  const state = setup('draft')
  await act(() => state.result.current('rename', state.execute))
  expect(state.drafts.save).not.toHaveBeenCalled()
  expect(state.open).not.toHaveBeenCalled()
  expect(state.execute).not.toHaveBeenCalled()
})
it('saves and releases the managed writer before opening the file and running its command', async () => {
  const state = setup('file')
  await act(() => state.result.current('rename', state.execute))
  expect(state.drafts.save).toHaveBeenCalledWith('owned')
  expect(state.drafts.close).toHaveBeenCalledWith('owned')
  expect(state.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/chosen/saved.md' }))
  expect(state.execute).toHaveBeenCalledOnce()
  expect(vi.mocked(state.drafts.close).mock.invocationCallOrder[0]).toBeLessThan(state.open.mock.invocationCallOrder[0])
})
it('retains the managed editor and does not execute file mutations when saving fails', async () => {
  const state = setup('file')
  vi.mocked(state.drafts.save).mockRejectedValue(new Error('read only'))
  await act(() => state.result.current('delete', state.execute))
  expect(state.drafts.active?.id).toBe('owned')
  expect(state.drafts.close).not.toHaveBeenCalled()
  expect(state.execute).not.toHaveBeenCalled()
  expect(state.drafts.report).toHaveBeenCalled()
})
it('refuses a command when navigation did not actually activate the saved file', async () => {
  const state = setup('file')
  state.open.mockImplementation(async () => {})
  await act(() => state.result.current('save_as', state.execute))
  expect(state.execute).not.toHaveBeenCalled()
  expect(state.drafts.report).toHaveBeenCalled()
})
it('coalesces repeated actions while a writer transfer is pending', async () => {
  const state = setup('file')
  let release: (() => void) | undefined
  vi.mocked(state.drafts.save).mockImplementation(() => new Promise<void>(resolve => { release = resolve }))
  await act(async () => {
    const first = state.result.current('rename', state.execute)
    await state.result.current('rename', state.execute)
    release?.()
    await first
  })
  expect(state.execute).toHaveBeenCalledOnce()
  expect(state.drafts.close).toHaveBeenCalledOnce()
})
it('does not steal a newly selected draft after a pending save', async () => {
  const state = setup('file')
  vi.mocked(state.drafts.save).mockImplementation(async () => { state.drafts.active = { kind: 'draft', id: 'new-selection' } as DraftWorkspace['active'] })
  await act(() => state.result.current('move', state.execute))
  expect(state.drafts.close).not.toHaveBeenCalled()
  expect(state.open).not.toHaveBeenCalled()
  expect(state.execute).not.toHaveBeenCalled()
})
