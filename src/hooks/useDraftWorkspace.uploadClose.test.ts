import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { draftBackend } from '../lib/draftBackend'
import { useDraftWorkspace } from './useDraftWorkspace'
vi.mock('../lib/draftBackend', () => ({ draftBackend: { restore: vi.fn(), create: vi.fn(), stage: vi.fn(), discard: vi.fn(), write: vi.fn(), maintain: vi.fn() } }))
vi.mock('./useImageDrop', () => ({ uploadImageFile: async () => 'data:image/png;base64,iVBORw0KGgo=' }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
it('waits for an upload and captures its image before treating a draft as empty', async () => {
  localStorage.clear()
  vi.mocked(draftBackend.restore).mockResolvedValue([])
  vi.mocked(draftBackend.create).mockImplementation(async source => ({ id: crypto.randomUUID(), revision: 0, source }))
  let complete!: (url: string) => void
  vi.mocked(draftBackend.stage).mockImplementation(() => new Promise(resolve => { complete = resolve }))
  const chooseClose = vi.fn().mockResolvedValue('cancel')
  const { result } = renderHook(() => useDraftWorkspace({ enabled: true, suggestedDirectory: '', beforeCreate: async () => {}, report: vi.fn(), chooseClose }))
  await waitFor(() => expect(result.current.ready).toBe(true))
  await act(() => result.current.create())
  const id = result.current.activeId ?? ''
  let editorSource = ''
  act(() => { result.current.registerSerializer(id, () => editorSource) })
  const upload = result.current.upload(id, new File(['image'], 'p.png', { type: 'image/png' }))
  const inserted = upload.then(url => { editorSource = `![image](${url})` })
  await waitFor(() => expect(draftBackend.stage).toHaveBeenCalled())
  let closing!: Promise<boolean>
  act(() => { closing = result.current.close(id) })
  expect(chooseClose).not.toHaveBeenCalled()
  expect(draftBackend.discard).not.toHaveBeenCalled()
  await act(async () => { complete('asset://owned'); await inserted; expect(await closing).toBe(false) })
  expect(chooseClose).toHaveBeenCalledWith(expect.objectContaining({ content: '![image](asset://owned)' }))
  expect(result.current.active?.content).toBe('![image](asset://owned)')
  expect(draftBackend.discard).not.toHaveBeenCalled()
})
