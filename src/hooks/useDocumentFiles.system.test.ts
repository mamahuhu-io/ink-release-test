import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDocumentFiles } from './useDocumentFiles'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

function options() {
  return {
    scope: '/docs', roots: ['/docs'], loading: false, activePath: '/docs/existing.md',
    pickOpen: vi.fn(), pickSave: vi.fn(), saveAll: vi.fn().mockResolvedValue(undefined),
    registerFolder: vi.fn().mockResolvedValue(undefined), authorizeFile: vi.fn(async (path: string) => path), read: vi.fn(), write: vi.fn(),
    loadEntry: vi.fn(async (path: string) => normalizeFileEntry({ path, filename: path.split('/').pop() })),
    open: vi.fn().mockResolvedValue(undefined), reportError: vi.fn(),
  }
}

describe('system document opening', () => {
  it('opens the supplied Unicode path without displaying a picker or writing the file', async () => {
    const config = options()
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.openPath('/docs/中文 document.md') })
    expect(config.pickOpen).not.toHaveBeenCalled()
    expect(config.saveAll).toHaveBeenCalledOnce()
    expect(config.write).not.toHaveBeenCalled()
    expect(config.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/docs/中文 document.md' }))
  })

  it('opens external files in request order without waiting for a parent-directory scan', async () => {
    const config = options()
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => {
      await Promise.all([result.current.openPath('/other/one.md'), result.current.openPath('/docs/two.md')])
    })
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.authorizeFile.mock.calls).toEqual([['/other/one.md'], ['/docs/two.md']])
    expect(config.open.mock.calls.map(([entry]) => entry.path)).toEqual(['/other/one.md', '/docs/two.md'])
  })

  it('rejects a failed save without opening a new document and accepts the next request', async () => {
    const config = options()
    config.saveAll.mockRejectedValueOnce(new Error('Disk full'))
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await expect(result.current.openPath('/docs/one.md')).rejects.toThrow('Disk full') })
    expect(config.open).not.toHaveBeenCalled()
    await act(async () => { await result.current.openPath('/docs/two.md') })
    expect(config.open).toHaveBeenCalledOnce()
  })
})
