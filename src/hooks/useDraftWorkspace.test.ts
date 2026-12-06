import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { draftBackend } from '../lib/draftBackend'
import { useDraftWorkspace } from './useDraftWorkspace'

vi.mock('../lib/draftBackend', () => ({ draftBackend: { create: vi.fn(), restore: vi.fn(), write: vi.fn(), close: vi.fn(), maintain: vi.fn(), discard: vi.fn() } }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
const stored = () => ({ id: crypto.randomUUID(), revision: 0, source: { content: 'recovered', suggestedName: null, suggestedDirectory: null } })
const report = vi.fn()
const options = { enabled: true, suggestedDirectory: '', beforeCreate: vi.fn(async () => {}), report, chooseClose: vi.fn(async () => 'discard' as const) }

describe('pathless workspace', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(draftBackend.restore).mockResolvedValue([])
    vi.mocked(draftBackend.create).mockImplementation(async source => ({ ...stored(), source }))
    vi.mocked(draftBackend.write).mockImplementation(async (id, expected, source) => ({ id, revision: expected + 1, source }))
    vi.mocked(draftBackend.close).mockResolvedValue()
    vi.mocked(draftBackend.discard).mockResolvedValue()
    vi.mocked(draftBackend.maintain).mockResolvedValue()
  })

  it('creates without a folder and captures editor contents before close', async () => {
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(() => result.current.create())
    const id = String(result.current.activeId)
    act(() => { result.current.registerSerializer(id, () => 'last keystroke') })
    await act(() => result.current.close(id))
    expect(draftBackend.discard).toHaveBeenCalledWith(id, 0)
    expect(draftBackend.write).not.toHaveBeenCalled()
    expect(result.current.documents).toEqual([])
  })

  it('does not close or lose a draft if its discard marker fails', async () => {
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(() => result.current.create())
    const id = String(result.current.activeId)
    act(() => result.current.edit(id, 'keep me'))
    vi.mocked(draftBackend.discard).mockRejectedValue(new Error('disk full'))
    await act(async () => { await expect(result.current.close(id)).rejects.toThrow('disk full') })
    expect(result.current.active?.content).toBe('keep me')
    expect(draftBackend.close).not.toHaveBeenCalled()
  })

  it('blocks editing during close and restores interaction after discard failure', async () => {
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(() => result.current.create())
    const id = String(result.current.activeId)
    act(() => result.current.edit(id, 'pending'))
    let rejectWrite: (error: Error) => void = () => {}
    vi.mocked(draftBackend.discard).mockImplementation(() => new Promise((_resolve, reject) => { rejectWrite = reject }))
    let closing: Promise<boolean> = Promise.resolve(false)
    act(() => { closing = result.current.close(id) })
    await waitFor(() => expect(result.current.closingIds).toContain(id))
    await waitFor(() => expect(draftBackend.discard).toHaveBeenCalled())
    await act(async () => {
      rejectWrite(new Error('disk full'))
      await expect(closing).rejects.toThrow('disk full')
    })
    expect(result.current.closingIds).not.toContain(id)
    expect(result.current.active?.content).toBe('pending')
  })

  it('recovers native source even when optional session metadata is damaged', async () => {
    const snapshot = stored()
    localStorage.setItem('ink:draft-session:v1', 'damaged')
    vi.mocked(draftBackend.restore).mockResolvedValue([snapshot])
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.active?.content).toBe('recovered')
  })

  it('restores saved tab order rather than backend identity order, retaining unknown recovered drafts', async () => {
    const first = stored(), second = stored(), extra = stored()
    localStorage.setItem('ink:draft-session:v1', JSON.stringify({ active: second.id, order: [second.id, 'missing', first.id, second.id] }))
    vi.mocked(draftBackend.restore).mockResolvedValue([first, second, extra])
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.documents.map(document => document.id)).toEqual([second.id, first.id, extra.id])
    expect(result.current.activeId).toBe(second.id)
  })

  it('persists all open draft identities when the active draft changes', async () => {
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(() => result.current.create('First'))
    await act(() => result.current.create('Second'))
    const ids = result.current.documents.map(document => document.id)
    act(() => result.current.select(ids[0]))
    expect(JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')).toEqual({ active: ids[0], order: ids })
  })

  it('does not replace main-window recovery metadata from an auxiliary workspace', async () => {
    const saved = JSON.stringify({ active: 'main-document', order: ['main-document'] })
    localStorage.setItem('ink:draft-session:v1', saved)
    const { result } = renderHook(() => useDraftWorkspace({ ...options, restoreDrafts: false }))
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(() => result.current.create('Auxiliary'))
    expect(localStorage.getItem('ink:draft-session:v1')).toBe(saved)
    expect(draftBackend.restore).not.toHaveBeenCalled()
  })

  it('keeps the user selection when recovery completes after an explicit selection', async () => {
    let complete!: (snapshots: ReturnType<typeof stored>[]) => void
    vi.mocked(draftBackend.restore).mockReturnValue(new Promise(resolve => { complete = resolve }))
    const { result } = renderHook(() => useDraftWorkspace(options))
    act(() => result.current.select(null))
    await act(async () => complete([stored()]))
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.documents).toHaveLength(1)
    expect(result.current.activeId).toBeNull()
  })

  it('backs up other drafts when one backup fails and retries the retained source', async () => {
    const first = stored(), second = stored()
    vi.mocked(draftBackend.restore).mockResolvedValue([first, second])
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    act(() => { result.current.edit(first.id, 'First pending'); result.current.edit(second.id, 'Second pending') })
    vi.mocked(draftBackend.write).mockImplementation(async (id, expected, source) => {
      if (id === first.id) throw new Error('Backup unavailable')
      return { id, revision: expected + 1, source }
    })
    await act(async () => { await expect(result.current.flush()).rejects.toThrow('Backup unavailable') })
    expect(draftBackend.write).toHaveBeenCalledWith(second.id, 0, expect.objectContaining({ content: 'Second pending' }))
    expect(result.current.documents[0].content).toBe('First pending')
    expect(result.current.pending).toBe(true)
    vi.mocked(draftBackend.write).mockImplementation(async (id, expected, source) => ({ id, revision: expected + 1, source }))
    await act(() => result.current.flush())
    expect(result.current.pending).toBe(false)
    expect(draftBackend.write).toHaveBeenLastCalledWith(first.id, 0, expect.objectContaining({ content: 'First pending' }))
  })

  it('does not continuously rearm backup attempts when storage remains unavailable', async () => {
    const first = stored(), second = stored()
    vi.mocked(draftBackend.restore).mockResolvedValue([first, second])
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    vi.useFakeTimers()
    try {
      vi.mocked(draftBackend.write).mockImplementation(async (id, expected, source) => {
        if (id === first.id) throw new Error('Backup unavailable')
        return { id, revision: expected + 1, source }
      })
      act(() => { result.current.edit(first.id, 'First'); result.current.edit(second.id, 'Second') })
      await act(async () => vi.advanceTimersByTimeAsync(1500))
      await act(async () => vi.advanceTimersByTimeAsync(1500))
      const attempts = vi.mocked(draftBackend.write).mock.calls.length
      await act(async () => vi.advanceTimersByTimeAsync(6000))
      expect(draftBackend.write).toHaveBeenCalledTimes(attempts)
      expect(result.current.active?.content).toBe('First')
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ message: 'Backup unavailable' }))
    } finally { vi.useRealTimers() }
  })

  it('serializes rapid creation and does not steal focus after the user selects a file', async () => {
    const completions: Array<() => void> = []
    vi.mocked(draftBackend.create).mockImplementation(source => new Promise(resolve => {
      completions.push(() => resolve({ ...stored(), source }))
    }))
    const { result } = renderHook(() => useDraftWorkspace(options))
    await waitFor(() => expect(result.current.ready).toBe(true))
    let first!: Promise<void>, second!: Promise<void>
    act(() => { first = result.current.create('first'); second = result.current.create('second') })
    await waitFor(() => expect(draftBackend.create).toHaveBeenCalledTimes(1))
    act(() => result.current.select(null))
    await act(async () => { completions[0](); await first })
    await waitFor(() => expect(draftBackend.create).toHaveBeenCalledTimes(2))
    await act(async () => { completions[1](); await second })
    expect(result.current.documents).toHaveLength(2)
    expect(result.current.activeId).toBeNull()
  })
})
