import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSystemDocumentOpen } from './useSystemDocumentOpen'

const native = vi.hoisted(() => ({ invoke: vi.fn(), listen: vi.fn(), unlisten: vi.fn(), track: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: native.invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: native.listen }))
vi.mock('../lib/telemetry', () => ({ trackEvent: native.track }))

let requests: Array<{ id: number; path: string }>
let notify: () => void
beforeEach(() => {
  vi.clearAllMocks()
  requests = [{ id: 1, path: '/docs/中文 file.md' }, { id: 2, path: '/other/two.markdown' }]
  native.listen.mockImplementation(async (_event, listener) => { notify = listener; return native.unlisten })
  native.invoke.mockImplementation(async (command, args) => {
    if (command === 'next_open_document') return requests[0] ?? null
    if (command === 'acknowledge_open_document' && requests[0]?.id === args.id) requests.shift()
  })
})

describe('native document queue consumer', () => {
  it('waits for session restoration, consumes cold requests in order, then handles live notifications', async () => {
    const openPath = vi.fn().mockResolvedValue(undefined)
    const reportError = vi.fn()
    const { rerender, unmount } = renderHook(({ ready }) => useSystemDocumentOpen({ enabled: true, ready, openPath, reportError }), {
      initialProps: { ready: false },
    })
    await waitFor(() => expect(native.listen).toHaveBeenCalled())
    expect(openPath).not.toHaveBeenCalled()
    rerender({ ready: true })
    await waitFor(() => expect(requests).toHaveLength(0))
    expect(openPath.mock.calls.map(([path]) => path)).toEqual(['/docs/中文 file.md', '/other/two.markdown'])
    requests.push({ id: 3, path: '/docs/three.md' })
    await act(async () => { notify(); notify() })
    await waitFor(() => expect(openPath).toHaveBeenCalledTimes(3))
    expect(native.track).toHaveBeenCalledWith('document_opened_from_os', { outcome: 'success' })
    unmount()
    await waitFor(() => expect(native.unlisten).toHaveBeenCalledOnce())
  })

  it('acknowledges only after opening finishes', async () => {
    let finish: () => void = () => {}
    const openPath = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    renderHook(() => useSystemDocumentOpen({ enabled: true, ready: true, openPath, reportError: vi.fn() }))
    await waitFor(() => expect(openPath).toHaveBeenCalledOnce())
    expect(requests).toHaveLength(2)
    await act(async () => { notify(); finish() })
    await waitFor(() => expect(requests).toHaveLength(0))
    expect(openPath).toHaveBeenCalledTimes(2)
  })

  it('reports one failure and continues with the next document without logging paths', async () => {
    const reportError = vi.fn()
    const openPath = vi.fn().mockRejectedValueOnce(new Error('missing')).mockResolvedValue(undefined)
    renderHook(() => useSystemDocumentOpen({ enabled: true, ready: true, openPath, reportError }))
    await waitFor(() => expect(requests).toHaveLength(0))
    expect(reportError).toHaveBeenCalledOnce()
    expect(native.track).toHaveBeenCalledWith('document_opened_from_os', { outcome: 'failed' })
    expect(openPath).toHaveBeenCalledTimes(2)
  })

  it('does not consume from auxiliary windows', async () => {
    renderHook(() => useSystemDocumentOpen({ enabled: false, ready: true, openPath: vi.fn(), reportError: vi.fn() }))
    await act(async () => {})
    expect(native.invoke).not.toHaveBeenCalled()
    expect(native.listen).not.toHaveBeenCalled()
  })
})
