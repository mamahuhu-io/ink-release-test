import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDocumentExit } from './useDocumentExit'

const native = vi.hoisted(() => ({
  close: vi.fn(), destroy: vi.fn(), invoke: vi.fn(),
  onClose: vi.fn(), listen: vi.fn(), windowListen: vi.fn(),
}))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ close: native.close, destroy: native.destroy, onCloseRequested: native.onClose, listen: native.windowListen }) }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: native.invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: native.listen }))

function listeners() { return [...native.listen.mock.calls, ...native.windowListen.mock.calls] }

function emitToWindow(name: string, label: string, payload: number) {
  const calls = [...native.listen.mock.calls, ...(label === 'main' ? native.windowListen.mock.calls : [])]
  return Promise.all(calls.filter(([event]) => event === name).map(([, callback]) => callback({ payload })))
}

function handler(name: string) {
  const call = listeners().find(([event]) => event === name)
  if (!call) throw new Error(`Missing test listener ${name}`)
  return call[1]
}

describe('document exit protection', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    native.onClose.mockResolvedValue(vi.fn())
    native.listen.mockResolvedValue(vi.fn())
    native.windowListen.mockResolvedValue(vi.fn())
    native.close.mockResolvedValue(undefined)
    native.destroy.mockResolvedValue(undefined)
    native.invoke.mockResolvedValue(undefined)
  })

  it.each([true, false])('closes the native window only when saving succeeds: %s', async success => {
    const save = success ? vi.fn().mockResolvedValue(undefined) : vi.fn().mockRejectedValue(new Error('Read-only disk'))
    const report = vi.fn()
    renderHook(() => useDocumentExit(save, report, true))
    await waitFor(() => expect(native.onClose).toHaveBeenCalled())
    const event = { preventDefault: vi.fn() }
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(event.preventDefault).toHaveBeenCalled()
    await waitFor(() => expect(save).toHaveBeenCalled())
    expect(native.destroy).toHaveBeenCalledTimes(success ? 1 : 0)
    expect(native.close).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledTimes(success ? 0 : 1)
  })

  it('reports a destroy failure and saves again on the next close request', async () => {
    const error = new Error('Window destruction denied')
    native.destroy.mockRejectedValueOnce(error)
    const save = vi.fn().mockResolvedValue(undefined)
    const report = vi.fn()
    renderHook(() => useDocumentExit(save, report, false))
    await waitFor(() => expect(native.onClose).toHaveBeenCalled())
    const event = { preventDefault: vi.fn() }
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(report).toHaveBeenCalledWith(error)
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(event.preventDefault).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenCalledTimes(2)
    expect(native.destroy).toHaveBeenCalledTimes(2)
    expect(report).toHaveBeenCalledTimes(1)
  })

  it('coalesces repeated close requests until the pending save finishes', async () => {
    let finishSave = () => {}
    const pending = new Promise<void>(resolve => { finishSave = resolve })
    const save = vi.fn(() => pending)
    renderHook(() => useDocumentExit(save, vi.fn(), true))
    await waitFor(() => expect(native.onClose).toHaveBeenCalled())
    const event = { preventDefault: vi.fn() }
    const first = native.onClose.mock.calls[0][0](event)
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(save).toHaveBeenCalledTimes(1)
    expect(native.destroy).not.toHaveBeenCalled()
    await act(async () => { finishSave(); await first })
    expect(event.preventDefault).toHaveBeenCalledTimes(2)
    expect(native.destroy).toHaveBeenCalledTimes(1)
  })

  it('retries saving after a previous save failure', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('Disk unavailable')).mockResolvedValue(undefined)
    renderHook(() => useDocumentExit(save, vi.fn(), true))
    await waitFor(() => expect(native.onClose).toHaveBeenCalled())
    const event = { preventDefault: vi.fn() }
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(native.destroy).not.toHaveBeenCalled()
    await act(async () => { await native.onClose.mock.calls[0][0](event) })
    expect(save).toHaveBeenCalledTimes(2)
    expect(native.destroy).toHaveBeenCalledTimes(1)
  })

  it.each([true, false])('acknowledges application quit only with the save result: %s', async success => {
    const save = success ? vi.fn().mockResolvedValue(undefined) : vi.fn().mockRejectedValue(new Error('Disk unavailable'))
    renderHook(() => useDocumentExit(save, vi.fn(), true))
    await waitFor(() => expect(native.listen).toHaveBeenCalled())
    await act(async () => { await handler('document-save-before-exit')({ payload: 7 }) })
    expect(native.invoke).toHaveBeenCalledWith('document_exit_ready', { saved: success, requestId: 7 })
    expect(native.destroy).not.toHaveBeenCalled()
  })

  it('reports a pending merge with existing translated copy and cancels that quit request', async () => {
    const report = vi.fn()
    native.invoke.mockRejectedValueOnce('git-sync-exit-pending')
    renderHook(() => useDocumentExit(vi.fn().mockResolvedValue(undefined), report, false))
    await waitFor(() => expect(listeners().some(([name]) => name === 'document-save-before-exit')).toBe(true))
    await act(async () => {
      await handler('document-save-before-exit')({ payload: 8 })
    })
    expect(report).toHaveBeenCalledWith(new Error('Sync in progress'))
    expect(native.invoke).toHaveBeenLastCalledWith('document_exit_ready', { saved: false, requestId: 8 })
    expect(native.destroy).not.toHaveBeenCalled()
  })
  it('does not destroy a window when its close decision cancels', async () => {
    const decisions = { prepare: vi.fn().mockResolvedValue(false), commit: vi.fn(), cancel: vi.fn() }
    const save = vi.fn()
    renderHook(() => useDocumentExit(save, vi.fn(), true, decisions))
    await waitFor(() => expect(native.onClose).toHaveBeenCalled())
    await act(async () => { await native.onClose.mock.calls[0][0]({ preventDefault: vi.fn() }) })
    expect(native.destroy).not.toHaveBeenCalled()
    expect(decisions.commit).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(decisions.cancel).toHaveBeenCalled()
  })
  it('separates prepare from commit and ignores stale or repeated requests', async () => {
    const decisions = { prepare: vi.fn().mockResolvedValue(true), commit: vi.fn(), cancel: vi.fn() }
    renderHook(() => useDocumentExit(vi.fn(), vi.fn(), true, decisions))
    await waitFor(() => expect(listeners().some(([name]) => name === 'document-commit-before-exit')).toBe(true))
    await act(async () => { await handler('document-save-before-exit')({ payload: 12 }); await handler('document-save-before-exit')({ payload: 12 }) })
    expect(decisions.prepare).toHaveBeenCalledTimes(1)
    expect(decisions.commit).not.toHaveBeenCalled()
    await act(async () => { await handler('document-commit-before-exit')({ payload: 11 }) })
    expect(decisions.commit).not.toHaveBeenCalled()
    await act(async () => { await handler('document-commit-before-exit')({ payload: 12 }) })
    expect(decisions.commit).toHaveBeenCalledTimes(1)
    expect(native.invoke).toHaveBeenCalledWith('document_exit_committed', { saved: true, requestId: 12 })
    await act(async () => { handler('document-exit-cancelled')({ payload: 12 }) })
    expect(decisions.cancel).toHaveBeenCalledTimes(1)
  })

  it('does not prepare or commit on behalf of another editor window', async () => {
    const decisions = { prepare: vi.fn().mockResolvedValue(true), commit: vi.fn(), cancel: vi.fn() }
    const save = vi.fn().mockResolvedValue(undefined)
    renderHook(() => useDocumentExit(save, vi.fn(), false, decisions))
    await waitFor(() => expect(listeners().some(([name]) => name === 'document-commit-before-exit')).toBe(true))
    act(() => { handler('document-exit-started')({ payload: 42 }) })
    await act(async () => { await emitToWindow('document-save-before-exit', 'document-other', 42) })
    expect(decisions.prepare).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(native.invoke).not.toHaveBeenCalled()
    await act(async () => { await emitToWindow('document-save-before-exit', 'main', 42) })
    await act(async () => { await emitToWindow('document-commit-before-exit', 'document-other', 42) })
    expect(decisions.commit).not.toHaveBeenCalled()
    await act(async () => { await emitToWindow('document-commit-before-exit', 'main', 42) })
    expect(decisions.prepare).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()
    expect(decisions.commit).toHaveBeenCalledOnce()
    expect(native.invoke).toHaveBeenCalledWith('document_exit_committed', { saved: true, requestId: 42 })
  })

  it('commits a prepared window when the start notification arrives late or repeats', async () => {
    const decisions = { prepare: vi.fn().mockResolvedValue(true), commit: vi.fn(), cancel: vi.fn() }
    const save = vi.fn().mockResolvedValue(undefined)
    renderHook(() => useDocumentExit(save, vi.fn(), false, decisions))
    await waitFor(() => expect(listeners().some(([name]) => name === 'document-commit-before-exit')).toBe(true))
    await act(async () => { await handler('document-save-before-exit')({ payload: 31 }) })
    await act(async () => {
      handler('document-exit-started')({ payload: 31 })
      handler('document-exit-started')({ payload: 31 })
      await handler('document-commit-before-exit')({ payload: 31 })
    })
    expect(decisions.prepare).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()
    expect(decisions.commit).toHaveBeenCalledOnce()
    expect(native.invoke).toHaveBeenCalledWith('document_exit_committed', { saved: true, requestId: 31 })
    expect(decisions.cancel).not.toHaveBeenCalled()
  })

  it('cancels overlapping quit without interrupting an in-progress local close decision', async () => {
    let choose!: (value: boolean) => void
    const decisions = { prepare: vi.fn(() => new Promise<boolean>(resolve => { choose = resolve })), commit: vi.fn(), cancel: vi.fn() }
    renderHook(() => useDocumentExit(vi.fn(), vi.fn(), true, decisions))
    await waitFor(() => expect(listeners().some(([name]) => name === 'document-commit-before-exit')).toBe(true))
    let close!: Promise<void>
    act(() => { close = native.onClose.mock.calls[0][0]({ preventDefault: vi.fn() }) })
    await waitFor(() => expect(decisions.prepare).toHaveBeenCalled())
    await act(async () => { handler('document-exit-started')({ payload: 20 }); await handler('document-save-before-exit')({ payload: 20 }) })
    expect(native.invoke).toHaveBeenCalledWith('document_exit_ready', { saved: false, requestId: 20 })
    act(() => { handler('document-exit-cancelled')({ payload: 20 }) })
    expect(decisions.cancel).not.toHaveBeenCalled()
    await act(async () => { choose(false); await close })
    expect(native.destroy).not.toHaveBeenCalled()
    expect(decisions.cancel).toHaveBeenCalledTimes(1)
  })

})
