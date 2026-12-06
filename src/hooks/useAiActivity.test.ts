import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAiActivity } from './useAiActivity'

class MockWebSocket {
  static latest: MockWebSocket | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  close = vi.fn()
  url: string

  constructor(url: string) {
    this.url = url
    MockWebSocket.latest = this
  }
}

beforeEach(() => {
  MockWebSocket.latest = null
  vi.stubGlobal('WebSocket', MockWebSocket)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function sendWsMessage(data: Record<string, unknown>) {
  MockWebSocket.latest?.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }))
}

describe('useAiActivity', () => {
  it('initializes with null highlight', () => {
    const { result } = renderHook(() => useAiActivity())
    expect(result.current.highlightElement).toBeNull()
    expect(result.current.highlightPath).toBeNull()
  })

  it('connects to ws://localhost:9711', () => {
    renderHook(() => useAiActivity())
    expect(MockWebSocket.latest).not.toBeNull()
    expect(MockWebSocket.latest?.url).toBe('ws://localhost:9711')
  })

  it('sets highlight on ui_action highlight message', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'highlight', element: 'editor', path: '/vault/test.md' })
    })
    expect(result.current.highlightElement).toBe('editor')
    expect(result.current.highlightPath).toBe('/vault/test.md')
  })

  it('auto-clears highlight after 800ms', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'highlight', element: 'tab', path: '/vault/note.md' })
    })
    expect(result.current.highlightElement).toBe('tab')
    act(() => { vi.advanceTimersByTime(800) })
    expect(result.current.highlightElement).toBeNull()
    expect(result.current.highlightPath).toBeNull()
  })

  it('resets timer on repeated highlight messages', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'highlight', element: 'editor' })
    })
    act(() => { vi.advanceTimersByTime(500) })
    // Second message resets the timer
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'highlight', element: 'documentlist' })
    })
    expect(result.current.highlightElement).toBe('documentlist')
    act(() => { vi.advanceTimersByTime(500) })
    // Still active — only 500ms since the second message
    expect(result.current.highlightElement).toBe('documentlist')
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current.highlightElement).toBeNull()
  })

  it('ignores non-ui_action messages', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      sendWsMessage({ type: 'other', action: 'highlight', element: 'editor' })
    })
    expect(result.current.highlightElement).toBeNull()
  })

  it('ignores malformed JSON', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      MockWebSocket.latest?.onmessage?.(new MessageEvent('message', { data: 'not json' }))
    })
    expect(result.current.highlightElement).toBeNull()
  })

  it('closes WebSocket on unmount', () => {
    const { unmount } = renderHook(() => useAiActivity())
    unmount()
    expect(MockWebSocket.latest?.close).toHaveBeenCalled()
  })

  it('handles highlight with no path', () => {
    const { result } = renderHook(() => useAiActivity())
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'highlight', element: 'properties' })
    })
    expect(result.current.highlightElement).toBe('properties')
    expect(result.current.highlightPath).toBeNull()
  })

  it('calls onOpenNote callback on open_document action', () => {
    const onOpenDocument = vi.fn()
    renderHook(() => useAiActivity({ onOpenDocument }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'open_document', path: 'project/foo.md' })
    })
    expect(onOpenDocument).toHaveBeenCalledWith('project/foo.md')
  })

  it('calls onOpenTab callback on open_document_tab action', () => {
    const onOpenTab = vi.fn()
    renderHook(() => useAiActivity({ onOpenTab }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'open_document_tab', path: 'note/bar.md' })
    })
    expect(onOpenTab).toHaveBeenCalledWith('note/bar.md')
  })

  it('calls onSetFilter callback on set_filter action', () => {
    const onSetFilter = vi.fn()
    renderHook(() => useAiActivity({ onSetFilter }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'set_filter', filterType: 'Project' })
    })
    expect(onSetFilter).toHaveBeenCalledWith('Project')
  })

  it('calls onDocumentFilesChanged callback on document_files_changed action', () => {
    const onDocumentFilesChanged = vi.fn()
    renderHook(() => useAiActivity({ onDocumentFilesChanged }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'document_files_changed', path: 'note/new.md' })
    })
    expect(onDocumentFilesChanged).toHaveBeenCalledWith('note/new.md')
  })

  it('calls onRecentFoldersChanged on recent_folders_changed action', () => {
    const onRecentFoldersChanged = vi.fn()
    renderHook(() => useAiActivity({ onRecentFoldersChanged }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'recent_folders_changed', path: '/vault/new', registrationType: 'attach' })
    })
    expect(onRecentFoldersChanged).toHaveBeenCalledWith('/vault/new')
  })

  it('does not call onOpenNote when path is missing', () => {
    const onOpenDocument = vi.fn()
    renderHook(() => useAiActivity({ onOpenDocument }))
    act(() => {
      sendWsMessage({ type: 'ui_action', action: 'open_document' })
    })
    expect(onOpenDocument).not.toHaveBeenCalled()
  })

  it('reconnects on close after delay', () => {
    renderHook(() => useAiActivity())
    const firstWs = MockWebSocket.latest
    act(() => { firstWs?.onclose?.() })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(MockWebSocket.latest).not.toBe(firstWs)
  })
})
