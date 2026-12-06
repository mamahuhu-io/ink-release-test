import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDocumentFiles } from './useDocumentFiles'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const options = () => ({
  scope: '/docs', loading: false,
  pickOpen: vi.fn().mockResolvedValue('/docs/a.md'),
  pickSave: vi.fn().mockResolvedValue('/docs/copy.md'),
  saveAll: vi.fn().mockResolvedValue(undefined),
  registerFolder: vi.fn().mockResolvedValue(undefined),
  authorizeFile: vi.fn(async (path: string) => path),
  roots: ['/docs'],
  read: vi.fn().mockResolvedValue('# Preserved\n'),
  write: vi.fn().mockResolvedValue(undefined),
  loadEntry: vi.fn(async (path: string) => normalizeFileEntry({ path, filename: path.split('/').pop() })),
  open: vi.fn().mockResolvedValue(undefined),
  reportError: vi.fn(),
  activePath: '/docs/a.md' as string | null,
})

describe('document file actions', () => {
  it('keeps the folder and tabs when the native picker resolves a macOS temporary-path alias', async () => {
    const config = { ...options(), scope: '/tmp/documents' }
    config.pickOpen.mockResolvedValue('/private/tmp/documents/a.md')
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.openFile() })
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.loadEntry).toHaveBeenCalledWith('/private/tmp/documents/a.md', '/tmp/documents')
    expect(config.open).toHaveBeenCalled()
  })
  it('opens a selected file without replacing the current folder', async () => {
    const config = options()
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.openFile() })
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/docs/a.md' }))
  })

  it('does not change folders or write a copy when saving fails', async () => {
    const config = options()
    config.saveAll.mockRejectedValue(new Error('Disk full'))
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.saveAs() })
    expect(config.write).not.toHaveBeenCalled()
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.reportError).toHaveBeenCalled()
  })

  it('copies the flushed source verbatim and opens the saved document', async () => {
    const config = options()
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.saveAs() })
    expect(config.saveAll).toHaveBeenCalled()
    expect(config.read).toHaveBeenCalledWith('/docs/a.md', '/docs')
    expect(config.write).toHaveBeenCalledWith('/docs/copy.md', '# Preserved\n', '/docs')
    expect(config.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/docs/copy.md' }))
  })

  it('does nothing when the file picker is cancelled', async () => {
    const config = options()
    config.pickOpen.mockResolvedValue(null)
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.openFile() })
    expect(config.saveAll).not.toHaveBeenCalled()
    expect(config.open).not.toHaveBeenCalled()
  })
  it('opens an outside file with an exact file grant and never registers its parent', async () => {
    const config = options()
    config.pickOpen.mockResolvedValue('/other/report.md')
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { void result.current.openFile() })
    expect(config.authorizeFile).toHaveBeenCalledWith('/other/report.md')
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/other/report.md' }))
  })

  it('opens a standalone file without selecting or indexing its parent', async () => {
    const config = { ...options(), scope: '', roots: [], activePath: null }
    config.pickOpen.mockResolvedValue('/other/report.md')
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { void result.current.openFile() })
    expect(config.registerFolder).not.toHaveBeenCalled()
    expect(config.authorizeFile).toHaveBeenCalledWith('/other/report.md')
    expect(config.open).toHaveBeenCalledWith(expect.objectContaining({ path: '/other/report.md' }))
  })

  it('reads an external active document from its own folder during Save As', async () => {
    const config = { ...options(), activePath: '/other/report.md', roots: ['/docs', '/other'] }
    const { result } = renderHook(() => useDocumentFiles(config))
    await act(async () => { await result.current.saveAs() })
    expect(config.read).toHaveBeenCalledWith('/other/report.md', '/other')
  })

})
