import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { FileEntry } from '../types'
import { draftBackend } from '../lib/draftBackend'
import { trackEvent } from '../lib/telemetry'
import { useDraftWorkspace } from './useDraftWorkspace'

vi.mock('../lib/draftBackend', () => ({ draftBackend: { create: vi.fn(), restore: vi.fn(), write: vi.fn(), close: vi.fn(), maintain: vi.fn(), hint: vi.fn(), prepare: vi.fn(), export: vi.fn(), commit: vi.fn(), finish: vi.fn(), writeFile: vi.fn() } }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
const entry = { path: '/chosen/saved.md', filename: 'saved.md' } as FileEntry
beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks()
  vi.mocked(draftBackend.restore).mockResolvedValue([])
  vi.mocked(draftBackend.create).mockImplementation(async source => ({ id: crypto.randomUUID(), revision: 0, source }))
  vi.mocked(draftBackend.write).mockImplementation(async (id, expected, source) => ({ id, revision: expected + 1, source }))
  vi.mocked(draftBackend.hint).mockResolvedValue(null)
  vi.mocked(draftBackend.prepare).mockResolvedValue({ token: 'token', path: entry.path, replace: false })
  vi.mocked(draftBackend.export).mockResolvedValue([])
  vi.mocked(draftBackend.finish).mockResolvedValue(entry)
})
it('deduplicates overlapping saves and treats a post-save index error as a reportable integration error', async () => {
  const report = vi.fn(); let choose!: (path: string) => void
  const pickSave = vi.fn(() => new Promise<string>(resolve => { choose = resolve }))
  const onSaved = vi.fn(async () => { throw new Error('index unavailable') })
  const { result } = renderHook(() => useDraftWorkspace({ enabled: true, suggestedDirectory: '', beforeCreate: async () => {}, report, pickSave, onSaved }))
  await waitFor(() => expect(result.current.ready).toBe(true))
  await act(() => result.current.create())
  const id = result.current.activeId ?? ''
  act(() => result.current.edit(id, 'saved source'))
  let first!: Promise<void>, repeated!: Promise<void>
  act(() => { first = result.current.save(id); repeated = result.current.save(id) })
  expect(first).toBe(repeated)
  await waitFor(() => expect(pickSave).toHaveBeenCalledTimes(1))
  await act(async () => { choose(entry.path); await first })
  expect(result.current.active).toMatchObject({ id, kind: 'file', content: 'saved source' })
  expect(draftBackend.commit).toHaveBeenCalledTimes(1)
  expect(draftBackend.finish).toHaveBeenCalledTimes(1)
  expect(onSaved).toHaveBeenCalledTimes(1)
  expect(report).toHaveBeenCalledWith(expect.objectContaining({ message: 'index unavailable' }))
  expect(vi.mocked(trackEvent).mock.calls.filter(([event]) => event === 'document_draft_saved')).toHaveLength(1)
  expect(vi.mocked(trackEvent).mock.calls.filter(([event]) => event === 'document_draft_save_failed')).toHaveLength(0)
})

it('saves the latest source while automatic draft backups keep failing', async () => {
  const report = vi.fn()
  vi.mocked(draftBackend.write).mockRejectedValue(new Error('backup permission denied'))
  const pickSave = vi.fn().mockResolvedValue(entry.path)
  const { result } = renderHook(() => useDraftWorkspace({ enabled: true, suggestedDirectory: '', beforeCreate: async () => {}, report, pickSave }))
  await waitFor(() => expect(result.current.ready).toBe(true))
  await act(() => result.current.create())
  const id = result.current.activeId ?? ''
  act(() => result.current.edit(id, 'latest unbacked source'))
  await act(async () => { await expect(result.current.flush()).rejects.toThrow('backup permission denied') })
  await act(() => result.current.save(id))
  expect(draftBackend.commit).toHaveBeenCalledWith(id, expect.anything(), 0, 'latest unbacked source', 'latest unbacked source')
  expect(result.current.active).toMatchObject({ id, kind: 'file', content: 'latest unbacked source' })
  expect(result.current.documents).toHaveLength(1)
})
