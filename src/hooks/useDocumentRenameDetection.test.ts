import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri/index'
import { useDocumentRenameDetection } from './useDocumentRenameDetection'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: vi.fn(() => true) }))

const renamedFiles = [{ old_path: 'old.md', new_path: 'new.md' }]

function renderDetection() {
  const reloadFileIndex = vi.fn()
  const setToastMessage = vi.fn()
  const hook = renderHook(() => useDocumentRenameDetection({
    documentRootPath: '/documents', reloadFileIndex, setToastMessage,
  }))
  return { ...hook, reloadFileIndex, setToastMessage }
}

describe('document root rename detection requests', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset()
    vi.mocked(isTauri).mockReturnValue(true)
  })

  it('checks the selected document root when the native window regains focus', async () => {
    vi.mocked(invoke).mockResolvedValue(renamedFiles)
    const { result } = renderDetection()
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(result.current.detectedRenames).toEqual(renamedFiles))
    expect(invoke).toHaveBeenCalledWith('detect_renames', {
      args: { documentRootPath: '/documents' },
    })
  })

  it('updates links in the same document root and refreshes after success', async () => {
    vi.mocked(invoke).mockResolvedValueOnce(renamedFiles).mockResolvedValueOnce(2)
    const { result, reloadFileIndex, setToastMessage } = renderDetection()
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(result.current.detectedRenames).toEqual(renamedFiles))
    await act(async () => { await result.current.handleUpdateWikilinks() })
    expect(invoke).toHaveBeenLastCalledWith('update_wikilinks_for_renames', {
      args: { documentRootPath: '/documents', renames: renamedFiles },
    })
    expect(result.current.detectedRenames).toEqual([])
    expect(reloadFileIndex).toHaveBeenCalledOnce()
    expect(setToastMessage).toHaveBeenCalledWith('Updated wikilinks in 2 files')
  })

  it('does not request native detection in the browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false)
    const { result } = renderDetection()
    act(() => { window.dispatchEvent(new Event('focus')) })
    await act(async () => { await result.current.handleUpdateWikilinks() })
    expect(invoke).not.toHaveBeenCalled()
  })
})
