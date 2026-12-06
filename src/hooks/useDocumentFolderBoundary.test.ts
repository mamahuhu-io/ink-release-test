import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDocumentFolderBoundary } from './useDocumentFolderBoundary'

const actions = () => ({
  selectFolder: vi.fn(), registerFolder: vi.fn(), openFolder: vi.fn(),
  createFolder: vi.fn(), removeFolder: vi.fn(),
})

describe('document folder boundary', () => {
  it('keeps folder action order across slow saves', async () => {
    const order: string[] = []
    const registry = actions()
    registry.selectFolder.mockImplementation(() => { order.push('select') })
    registry.removeFolder.mockImplementation(() => { order.push('remove') })
    let release: () => void = () => undefined
    const pendingSave = new Promise<void>(resolve => { release = resolve })
    const save = vi.fn().mockReturnValueOnce(pendingSave).mockResolvedValue(undefined)
    const { result } = renderHook(() => useDocumentFolderBoundary(registry, save, vi.fn()))
    const operations: Promise<void>[] = []
    await act(async () => {
      operations.push(result.current.selectFolder('/one'), result.current.removeFolder('/one'))
    })
    await act(async () => { release(); await Promise.all(operations) })
    expect(order).toEqual(['select', 'remove'])
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('waits for every document to save before changing folder', async () => {
    const registry = actions()
    let finish = () => {}
    const save = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
    const { result } = renderHook(() => useDocumentFolderBoundary(registry, save, vi.fn()))
    let switching: Promise<void>
    await act(async () => { switching = result.current.selectFolder('/next') })
    expect(registry.selectFolder).not.toHaveBeenCalled()
    await act(async () => { finish(); await switching })
    expect(registry.selectFolder).toHaveBeenCalledWith('/next')
  })

  it('retains the folder on save errors for selection, opening, creation and removal', async () => {
    const registry = actions()
    const report = vi.fn()
    const error = new Error('Disk full')
    const { result } = renderHook(() => useDocumentFolderBoundary(registry, vi.fn().mockRejectedValue(error), report))
    await act(async () => {
      await result.current.selectFolder('/next')
      await result.current.openFolder()
      await result.current.createFolder()
      await result.current.removeFolder('/current')
    })
    expect(registry.selectFolder).not.toHaveBeenCalled()
    expect(registry.openFolder).not.toHaveBeenCalled()
    expect(registry.createFolder).not.toHaveBeenCalled()
    expect(registry.removeFolder).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledTimes(4)
    expect(report).toHaveBeenCalledWith(error, 'save')
  })

  it('propagates registration failure so onboarding cannot announce a successful open', async () => {
    const registry = actions()
    const error = new Error('Permission denied')
    registry.registerFolder.mockRejectedValue(error)
    const report = vi.fn()
    const { result } = renderHook(() => useDocumentFolderBoundary(registry, vi.fn().mockResolvedValue(undefined), report))
    await act(async () => {
      await expect(result.current.registerFolder('/next', 'Next')).rejects.toBe(error)
    })
    expect(report).toHaveBeenCalledWith(error, 'folder')
  })
})


it('reports folder creation errors separately after a successful save', async () => {
  const registry = actions()
  const error = new Error('Choose an empty folder')
  registry.createFolder.mockRejectedValue(error)
  const report = vi.fn()
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(() => useDocumentFolderBoundary(registry, save, report))
  await act(() => result.current.createFolder())
  expect(save).toHaveBeenCalledOnce()
  expect(report).toHaveBeenCalledWith(error, 'folder')
})
