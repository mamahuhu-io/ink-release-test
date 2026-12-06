import { beforeEach, describe, expect, it, vi } from 'vitest'

const trackEvent = vi.hoisted(() => vi.fn())
vi.mock('./telemetry', () => ({ trackEvent }))

describe('document-root startup telemetry', () => {
  beforeEach(() => trackEvent.mockReset())

  it('records the document-root event with safe startup metrics', async () => {
    const analytics = await import('./productAnalytics')
    analytics.trackStartupActiveDocumentRootUsable({
      activeDocumentRootEntryCount: 42,
      activeDocumentRootUsableMs: 700,
      nativeElapsedMs: 720,
      reactShellMs: 100,
      source: 'snapshot',
      targetMs: 800,
    })

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith('startup_active_document_root_usable', {
      active_document_root_entry_count: 42,
      active_document_root_usable_ms: 700,
      native_elapsed_ms: 720,
      react_shell_ms: 100,
      source: 'snapshot',
      target_met: 1,
      target_ms: 800,
    })
  })

  it('retains unavailable timing markers and records a missed target', async () => {
    const analytics = await import('./productAnalytics')
    analytics.trackStartupActiveDocumentRootUsable({
      activeDocumentRootEntryCount: 0,
      activeDocumentRootUsableMs: 801,
      nativeElapsedMs: null,
      reactShellMs: null,
      source: 'scan',
      targetMs: 800,
    })

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith('startup_active_document_root_usable', {
      active_document_root_entry_count: 0,
      active_document_root_usable_ms: 801,
      native_elapsed_ms: -1,
      react_shell_ms: -1,
      source: 'scan',
      target_met: 0,
      target_ms: 800,
    })
  })
})
