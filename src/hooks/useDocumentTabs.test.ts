import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTabManagement, clearPrefetchCache } from './useTabManagement'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { mockInvoke } from '../mock-tauri/index'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(async () => '# Document'),
}))

const entry = (name: string) => normalizeFileEntry({ path: `/docs/${name}.md`, filename: `${name}.md` })

describe('document tabs', () => {
  beforeEach(() => {
    clearPrefetchCache()
    vi.mocked(mockInvoke).mockResolvedValue('# Document')
  })

  it('keeps independently opened documents and does not duplicate a reopened tab', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { await result.current.handleSelectDocument(entry('one')) })
    await act(async () => { await result.current.handleSelectDocument(entry('two')) })
    await act(async () => { await result.current.handleSelectDocument(entry('one')) })
    expect(result.current.tabs.map(tab => tab.entry.filename)).toEqual(['one.md', 'two.md'])
    expect(result.current.activeTabPath).toBe('/docs/one.md')
  })

  it('retains the document when saving before close fails', async () => {
    const beforeNavigate = vi.fn().mockRejectedValue(new Error('Disk full'))
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, beforeNavigate }))
    await act(async () => { await result.current.openTabWithContent(entry('one'), '# Unsaved') })
    await act(async () => { await result.current.handleCloseTab('/docs/one.md') })
    expect(result.current.tabs).toHaveLength(1)
    expect(result.current.tabs[0].content).toBe('# Unsaved')
  })

  it('saves before closing and activates the neighboring document', async () => {
    const beforeNavigate = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, beforeNavigate }))
    await act(async () => { await result.current.openTabWithContent(entry('one'), '# One') })
    await act(async () => { await result.current.openTabWithContent(entry('two'), '# Two') })
    await act(async () => { await result.current.handleCloseTab('/docs/two.md') })
    expect(beforeNavigate).toHaveBeenCalledWith('/docs/two.md', '/docs/one.md')
    expect(result.current.activeTabPath).toBe('/docs/one.md')
    expect(result.current.tabs.map(tab => tab.content)).toEqual(['# One'])
  })

  it('switches tabs through the save boundary', async () => {
    const beforeNavigate = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, beforeNavigate }))
    await act(async () => { await result.current.openTabWithContent(entry('one'), '# One') })
    await act(async () => { await result.current.openTabWithContent(entry('two'), '# Two') })
    beforeNavigate.mockClear()
    await act(async () => { await result.current.handleSwitchTab('/docs/one.md') })
    expect(beforeNavigate).toHaveBeenCalledWith('/docs/two.md', '/docs/one.md')
  })

  it('keeps existing buffers and selection when another document cannot be opened', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { await result.current.openTabWithContent(entry('one'), '# Unsaved') })
    vi.mocked(mockInvoke).mockRejectedValue(new Error('Read failed'))
    await act(async () => { await result.current.handleSelectDocument(entry('missing')) })
    expect(result.current.tabs.map(tab => tab.content)).toEqual(['# Unsaved'])
    expect(result.current.activeTabPath).toBe('/docs/one.md')
  })

  it.each(['native.error.noDocumentFolder', 'native.error.documentFolderUnavailable'])(
    'keeps both open buffers and reports the original current-protocol error for %s', async key => {
      const onDocumentRootUnavailable = vi.fn()
      const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, onDocumentRootUnavailable }))
      const contents = ['# Unsaved\r\n\r\nExact buffer bytes.', '# Second open document']
      await act(async () => { result.current.openTabWithContent(entry('one'), contents[0]) })
      await act(async () => { result.current.openTabWithContent(entry('two'), contents[1]) })
      const error = new Error(`ink:i18n-error:${JSON.stringify({ key })}`)
      vi.mocked(mockInvoke).mockClear().mockRejectedValue(error)
      await act(async () => { await result.current.handleSelectDocument(entry('missing')) })
      expect(result.current.tabs.map(tab => tab.content)).toEqual(contents)
      expect(result.current.tabs.map(tab => tab.entry.path)).toEqual(['/docs/one.md', '/docs/two.md'])
      expect(result.current.activeTabPath).toBe('/docs/two.md')
      expect(mockInvoke).toHaveBeenCalledTimes(1)
      expect(onDocumentRootUnavailable).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ path: '/docs/missing.md' }), error)
    },
  )

  it('does not select a tab that was closed while its save boundary was pending', async () => {
    const beforeNavigate = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, beforeNavigate }))
    await act(async () => { result.current.openTabWithContent(entry('one'), '# One') })
    await act(async () => { result.current.openTabWithContent(entry('two'), '# Two') })
    let finishSave = () => {}
    beforeNavigate.mockImplementationOnce(() => new Promise<void>(resolve => { finishSave = resolve }))
    let switching: Promise<void>
    act(() => { switching = result.current.handleSwitchTab('/docs/one.md') })
    await act(async () => { await result.current.handleCloseTab('/docs/one.md') })
    await act(async () => { finishSave(); await switching })
    expect(result.current.activeTabPath).toBe('/docs/two.md')
    expect(result.current.requestedActiveTabPathRef.current).toBe('/docs/two.md')
  })

  it('ignores switching to a document that is not open', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { result.current.openTabWithContent(entry('one'), '# One') })
    await act(async () => { await result.current.handleSwitchTab('/docs/missing.md') })
    expect(result.current.activeTabPath).toBe('/docs/one.md')
  })

  it('removes only the deleted document without attempting to save it again', async () => {
    const beforeNavigate = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, beforeNavigate }))
    await act(async () => { result.current.openTabWithContent(entry('one'), '# One') })
    await act(async () => { result.current.openTabWithContent(entry('two'), '# Two') })
    beforeNavigate.mockClear()
    act(() => { result.current.removeTab('/docs/two.md') })
    expect(result.current.tabs.map(tab => tab.content)).toEqual(['# One'])
    expect(result.current.activeTabPath).toBe('/docs/one.md')
    expect(beforeNavigate).not.toHaveBeenCalled()
  })
  it('reloads a clean background document when switching after an external edit', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true }))
    await act(async () => { result.current.openTabWithContent(entry('one'), '# Old') })
    await act(async () => { result.current.openTabWithContent(entry('two'), '# Two') })
    vi.mocked(mockInvoke).mockResolvedValue('# Changed by external editor')
    await act(async () => { await result.current.handleSwitchTab('/docs/one.md') })
    expect(result.current.tabs.find(tab => tab.entry.path === '/docs/one.md')?.content).toBe('# Changed by external editor')
  })

  it('preserves an unsaved background buffer when selecting its tab', async () => {
    const { result } = renderHook(() => useTabManagement({ retainOpenTabs: true, hasUnsavedChanges: path => path === '/docs/one.md' }))
    await act(async () => { result.current.openTabWithContent(entry('one'), '# Unsaved') })
    await act(async () => { result.current.openTabWithContent(entry('two'), '# Two') })
    vi.mocked(mockInvoke).mockResolvedValue('# External')
    await act(async () => { await result.current.handleSwitchTab('/docs/one.md') })
    expect(result.current.tabs.find(tab => tab.entry.path === '/docs/one.md')?.content).toBe('# Unsaved')
  })

})
