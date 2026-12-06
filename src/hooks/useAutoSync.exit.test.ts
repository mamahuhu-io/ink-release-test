import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutoSync } from './useAutoSync'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: invoke }))

const options = { documentRootPath: '/fixture', intervalMinutes: 5, onDocumentRootUpdated: vi.fn(), onConflict: vi.fn(), onToast: vi.fn() }
const pulls = () => invoke.mock.calls.filter(([command]) => command === 'git_pull').length

describe('sync exit boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invoke.mockImplementation(async command => {
      if (command === 'get_conflict_files') return []
      if (command === 'git_pull') return { status: 'up_to_date', updatedFiles: [], conflictFiles: [] }
      return { hasRemote: true, ahead: 0, behind: 0 }
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('blocks manual and focus sync during exit, and resumes after cancelled exit', async () => {
    const { result } = renderHook(() => useAutoSync(options))
    await waitFor(() => expect(result.current.syncStatus).toBe('idle'))
    await waitFor(() => expect(pulls()).toBe(1))
    const later = Date.now() + 60_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    await act(async () => {
      globalThis.window.dispatchEvent(new globalThis.Event('ink:exit-started'))
      globalThis.window.dispatchEvent(new globalThis.Event('focus'))
      result.current.triggerSync()
      result.current.pullAndPush()
    })
    expect(pulls()).toBe(1)
    await act(async () => {
      globalThis.window.dispatchEvent(new globalThis.Event('ink:exit-cancelled'))
      result.current.triggerSync()
    })
    await waitFor(() => expect(pulls()).toBe(2))
  })

  it('does not start another pull for an unrelated settings rerender', async () => {
    const { result, rerender } = renderHook(() => useAutoSync({ ...options, documentRootPaths: ['/fixture'] }))
    await waitFor(() => expect(pulls()).toBe(1))
    await waitFor(() => expect(result.current.syncStatus).toBe('idle'))
    await act(async () => { rerender() })
    expect(pulls()).toBe(1)
  })
})
