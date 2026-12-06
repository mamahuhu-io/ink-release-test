import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../components/sheetEditorEntryFixture'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { clearDocumentContentCache, loadContentForOpen } from './documentContentCache'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: vi.fn(), mockInvoke: vi.fn() }))

function openDocument(): Promise<string> {
  return loadContentForOpen({
    entry: makeEntry({ path: '/documents/example.md', filename: 'example.md' }),
    forceReload: true,
    cachedEntry: null,
  })
}

describe('document content retry behavior', () => {
  beforeEach(() => {
    clearDocumentContentCache()
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  afterEach(() => {
    clearDocumentContentCache()
    vi.useRealTimers()
  })

  it('tries four times at the existing intervals and rejects with the final error', async () => {
    const finalError = new Error('Read temporarily unavailable')
    vi.mocked(mockInvoke)
      .mockRejectedValueOnce(new Error('First transient failure'))
      .mockRejectedValueOnce(new Error('Second transient failure'))
      .mockRejectedValueOnce(new Error('Third transient failure'))
      .mockRejectedValue(finalError)
    const outcome = openDocument().catch(error => error)
    await vi.advanceTimersByTimeAsync(0)
    expect(mockInvoke).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(119)
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(mockInvoke).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(319)
    expect(mockInvoke).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(mockInvoke).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(799)
    expect(mockInvoke).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(mockInvoke).toHaveBeenCalledTimes(4)
    expect(await outcome).toBe(finalError)
    await vi.advanceTimersByTimeAsync(1240)
    expect(mockInvoke).toHaveBeenCalledTimes(4)
  })

  it('stops retrying when a transient failure recovers', async () => {
    vi.mocked(mockInvoke)
      .mockRejectedValueOnce(new Error('Read temporarily unavailable'))
      .mockResolvedValue('# Recovered')
    const outcome = openDocument()
    await vi.advanceTimersByTimeAsync(120)
    expect(await outcome).toBe('# Recovered')
    await vi.advanceTimersByTimeAsync(1240)
    expect(mockInvoke).toHaveBeenCalledTimes(2)
  })

  it('also retries a synchronous command failure', async () => {
    vi.mocked(mockInvoke)
      .mockImplementationOnce(() => { throw new Error('Read temporarily unavailable') })
      .mockResolvedValue('# Recovered')
    const outcome = openDocument()
    await vi.advanceTimersByTimeAsync(120)
    expect(await outcome).toBe('# Recovered')
    expect(mockInvoke).toHaveBeenCalledTimes(2)
  })

  it.each([
    'ink:i18n-error:{"key":"native.error.noDocumentFolder"}',
    'ink:i18n-error:{"key":"native.error.documentFolderUnavailable"}',
    'File does not exist: /documents/example.md',
    'File is not valid UTF-8 text: /documents/example.md',
  ])('does not retry a terminal error: %s', async message => {
    const failure = new Error(message)
    vi.mocked(mockInvoke).mockRejectedValue(failure)
    const outcome = openDocument().catch(error => error)
    await vi.advanceTimersByTimeAsync(1240)
    expect(await outcome).toBe(failure)
    await vi.advanceTimersByTimeAsync(1240)
    expect(mockInvoke).toHaveBeenCalledTimes(1)
  })
})
