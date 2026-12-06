import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { OpenDocument } from '../models/openDocument'
import { useDraftCloseLifecycle } from './useDraftCloseLifecycle'

function setup() {
  const documents = new Map<string, OpenDocument>(['one', 'two'].map(id => [id, { id, kind: 'draft', content: id, revision: 1, backedUpRevision: 1 }]))
  const blocked = new Set<string>()
  const options = { blocked: () => blocked, ids: () => [...documents.keys()], settle: vi.fn().mockResolvedValue(undefined), capture: (id: string) => documents.get(id), choose: vi.fn().mockResolvedValue('discard'), save: vi.fn(), discard: vi.fn(async (id: string) => { documents.delete(id) }), closeFile: vi.fn() }
  return { documents, options }
}
describe('close lifecycle coordination', () => {
  it('defers all discards until commit and restores interaction after cancellation', async () => {
    const { documents, options } = setup()
    const { result } = renderHook(() => useDraftCloseLifecycle(options))
    await act(async () => { expect(await result.current.prepareExit()).toBe(true) })
    expect(result.current.closingIds).toEqual(['one', 'two'])
    expect(options.discard).not.toHaveBeenCalled()
    act(() => result.current.cancelExit())
    expect(documents.size).toBe(2)
    expect(options.blocked().size).toBe(0)
    await act(async () => { expect(await result.current.prepareExit()).toBe(true); await result.current.commitExit() })
    expect(documents.size).toBe(0)
  })
  it('coalesces repeated tab-close clicks and keeps content after a failed marker write', async () => {
    const { options, documents } = setup(); let choose!: (value: string) => void
    options.choose.mockImplementation(() => new Promise(resolve => { choose = resolve }))
    const { result } = renderHook(() => useDraftCloseLifecycle(options))
    let first!: Promise<boolean>, second!: Promise<boolean>
    act(() => { first = result.current.close('one'); second = result.current.close('one') })
    expect(first).toBe(second)
    await waitFor(() => expect(options.choose).toHaveBeenCalledTimes(1))
    options.discard.mockRejectedValueOnce(new Error('marker failed'))
    await act(async () => { choose('discard'); await expect(first).rejects.toThrow('marker failed') })
    expect(documents.has('one')).toBe(true)
    expect(result.current.closingIds).toEqual([])
    expect(options.blocked().has('one')).toBe(false)
  })
  it('uses cancellation of an overlapping tab close to cancel exit without asking twice', async () => {
    const { options, documents } = setup(); let choose!: (choice: string) => void
    options.choose.mockImplementation(() => new Promise(resolve => { choose = resolve }))
    const { result } = renderHook(() => useDraftCloseLifecycle(options))
    let closing!: Promise<boolean>, exiting!: Promise<boolean>
    act(() => { closing = result.current.close('one') })
    await waitFor(() => expect(options.choose).toHaveBeenCalledTimes(1))
    act(() => { exiting = result.current.prepareExit() })
    await act(async () => { choose('cancel'); expect(await closing).toBe(false); expect(await exiting).toBe(false) })
    expect(options.choose).toHaveBeenCalledTimes(1)
    expect(options.discard).not.toHaveBeenCalled()
    expect(documents.size).toBe(2)
    expect(options.blocked().size).toBe(0)
  })

})
