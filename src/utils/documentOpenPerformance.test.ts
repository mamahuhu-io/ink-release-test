import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  beginDocumentOpenTrace,
  failDocumentOpenTrace,
  finishDocumentOpenTrace,
  logKeyboardNavigationTrace,
  markDocumentOpenTrace,
} from './documentOpenPerformance'

const VITEST_WORKER_DESCRIPTOR = Object.getOwnPropertyDescriptor(globalThis, '__vitest_worker__')

describe('noteOpenPerformance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    if (VITEST_WORKER_DESCRIPTOR) {
      Reflect.deleteProperty(globalThis, '__vitest_worker__')
    }
  })

  afterEach(() => {
    if (VITEST_WORKER_DESCRIPTOR) {
      Object.defineProperty(globalThis, '__vitest_worker__', VITEST_WORKER_DESCRIPTOR)
    }
  })

  it('logs a completed note-open trace with detailed stage timing', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    const nowSpy = vi.spyOn(performance, 'now')
    nowSpy
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(120)
      .mockReturnValueOnce(150)
      .mockReturnValueOnce(170)
      .mockReturnValueOnce(200)
      .mockReturnValueOnce(245)
      .mockReturnValueOnce(255)
      .mockReturnValueOnce(290)
      .mockReturnValueOnce(315)

    beginDocumentOpenTrace('/vault/note.md', 'sidebar')
    markDocumentOpenTrace('/vault/note.md', 'beforeNavigateStart')
    markDocumentOpenTrace('/vault/note.md', 'beforeNavigateEnd')
    markDocumentOpenTrace('/vault/note.md', 'cacheReady')
    markDocumentOpenTrace('/vault/note.md', 'freshnessCheckStart')
    markDocumentOpenTrace('/vault/note.md', 'freshnessCheckEnd')
    markDocumentOpenTrace('/vault/note.md', 'contentLoadStart')
    markDocumentOpenTrace('/vault/note.md', 'contentLoadEnd')
    finishDocumentOpenTrace('/vault/note.md')

    expect(debugSpy).toHaveBeenCalledWith(
      '[perf] noteOpen path=/vault/note.md source=sidebar total=215.0ms beforeNavigate=30.0ms freshnessCheck=45.0ms contentLoad=35.0ms editorSwap=25.0ms cache=hit',
    )
  })

  it('logs when an in-flight note open is superseded by another one', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})
    const nowSpy = vi.spyOn(performance, 'now')
    nowSpy
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(35)
      .mockReturnValueOnce(55)

    beginDocumentOpenTrace('/vault/alpha.md', 'sidebar')
    beginDocumentOpenTrace('/vault/beta.md', 'search')
    failDocumentOpenTrace('/vault/beta.md', 'cleanup')

    expect(debugSpy).toHaveBeenNthCalledWith(
      1,
      '[perf] noteOpen cancel path=/vault/alpha.md source=sidebar total=25.0ms reason=superseded',
    )
    expect(debugSpy).toHaveBeenNthCalledWith(
      2,
      '[perf] noteOpen cancel path=/vault/beta.md source=search total=20.0ms reason=cleanup',
    )
  })

  it('only logs keyboard traces when the list is large or slow enough', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

    logKeyboardNavigationTrace('down', 100, 3)
    logKeyboardNavigationTrace('up', 600, 5)

    expect(debugSpy).toHaveBeenCalledTimes(1)
    expect(debugSpy).toHaveBeenCalledWith(
      '[perf] noteListKeyboard direction=up items=600 move=5.0ms',
    )
  })
})
