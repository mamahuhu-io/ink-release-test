import { useEffect, useRef } from 'react'
import { isTauri } from '../mock-tauri/index'
import { trackEvent } from '../lib/telemetry'
import { cleanupTauriEventListener } from '../utils/tauriEventCleanup'

interface SystemDocumentOptions {
  enabled: boolean
  ready: boolean
  openPath: (path: string) => Promise<void>
  reportError: (error: unknown) => void
}

interface OpenRequest { id: number; path: string }
interface QueueTransport {
  next: () => Promise<OpenRequest | null>
  acknowledge: (id: number) => Promise<void>
}

function documentConsumer(options: () => SystemDocumentOptions, transport: QueueTransport) {
  let disposed = false
  let running = false
  let notified = false
  async function open(request: OpenRequest) {
    try {
      await options().openPath(request.path)
      trackEvent('document_opened_from_os', { outcome: 'success' })
    } catch (error) {
      options().reportError(error)
      trackEvent('document_opened_from_os', { outcome: 'failed' })
    }
    if (!disposed) await transport.acknowledge(request.id)
  }
  const canContinue = () => !disposed && options().ready
  async function drain() {
    if (running || !canContinue()) return
    running = true
    try {
      do {
        notified = false
        const request = await transport.next()
        if (!canContinue()) break
        if (request) {
          await open(request)
          notified = true
        }
      } while (notified && canContinue())
    } catch (error) { options().reportError(error) }
    finally { running = false }
  }
  return {
    wake: () => { notified = true; void drain() },
    dispose: () => { disposed = true },
  }
}

/** Subscribe before reading the native queue, then wait for session restoration. */
export function useSystemDocumentOpen(options: SystemDocumentOptions) {
  const latest = useRef(options)
  const wake = useRef<() => void>(() => {})
  useEffect(() => { latest.current = options })
  useEffect(() => {
    if (!options.enabled || !isTauri()) return
    let disposed = false
    let stopListening: (() => void) | undefined
    let consumer: ReturnType<typeof documentConsumer> | undefined
    async function bind() {
      const [{ invoke }, { listen }] = await Promise.all([
        import('@tauri-apps/api/core'), import('@tauri-apps/api/event'),
      ])
      if (disposed) return
      consumer = documentConsumer(() => latest.current, {
        next: () => invoke<OpenRequest | null>('next_open_document'),
        acknowledge: id => invoke('acknowledge_open_document', { id }),
      })
      wake.current = consumer.wake
      stopListening = await listen('document-open-pending', consumer.wake)
      if (disposed) cleanupTauriEventListener(stopListening)
      else consumer.wake()
    }
    void bind().catch(error => { if (!disposed) latest.current.reportError(error) })
    return () => {
      disposed = true
      consumer?.dispose()
      wake.current = () => {}
      cleanupTauriEventListener(stopListening)
    }
  }, [options.enabled])
  useEffect(() => { if (options.ready) wake.current() }, [options.ready])
}
