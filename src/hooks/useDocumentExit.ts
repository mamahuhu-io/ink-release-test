import { setDocumentExitPending, isDocumentExitPending } from '../lib/documentExitGuard'
import { useEffect, useRef, useState } from 'react'
import { isTauri } from '../mock-tauri/index'
import { resolveEffectiveLocale, translate } from '../lib/i18n'

interface ExitDecisions { prepare: () => Promise<boolean>; commit: () => Promise<void>; cancel: () => void }
/** Native quit prepares every window before any discard is committed. */
export function useDocumentExit(save: () => Promise<void>, reportError: (error: unknown) => void, dirty: boolean, decisions?: ExitDecisions) {
  const latest = useRef({ save, reportError, decisions })
  useEffect(() => { latest.current = { save, reportError, decisions } })
  const [exiting, setExiting] = useState(false)
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty && !isDocumentExitPending()) event.preventDefault() }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty])
  useEffect(() => {
    if (!isTauri()) return
    let disposed = false, closing = false, localClosing = false
    let request: number | null = null
    let prepared: number | null = null
    let committing: number | null = null, committed: number | null = null, finished = 0
    const cleanup: Array<() => void> = []
    const keep = (unlisten: () => void) => { if (disposed) unlisten(); else cleanup.push(unlisten) }
    const start = () => { setDocumentExitPending(true); setExiting(true); window.dispatchEvent(new Event('ink:exit-started')) }
    const cancel = () => {
      finished = Math.max(finished, request ?? 0)
      request = null; prepared = null; committing = null; committed = null;
      if (localClosing) return
      latest.current.decisions?.cancel(); setDocumentExitPending(false); setExiting(false)
      window.dispatchEvent(new Event('ink:exit-cancelled'))
    }
    const prepare = async () => {
      if (latest.current.decisions && !await latest.current.decisions.prepare()) return false
      await latest.current.save()
      return true
    }
    const report = (error: unknown) => latest.current.reportError(error === 'git-sync-exit-pending'
      ? new Error(translate(resolveEffectiveLocale(document.documentElement.lang), 'status.sync.inProgress')) : error)
    const blockKeyboard = (event: KeyboardEvent) => {
      if (isDocumentExitPending()) { event.preventDefault(); event.stopImmediatePropagation() }
    }
    document.addEventListener('keydown', blockKeyboard, true)
    const canPrepare = (id: number) => id > finished && (request === null || request === id) && prepared !== id
    async function bind() {
      const [{ getCurrentWindow }, { listen }, { invoke }] = await Promise.all([
        import('@tauri-apps/api/window'), import('@tauri-apps/api/event'), import('@tauri-apps/api/core'),
      ])
      if (disposed) return
      const nativeWindow = getCurrentWindow()
      keep(await nativeWindow.onCloseRequested(async event => {
        event.preventDefault()
        if (closing || request !== null) return
        closing = true; localClosing = true; start()
        try {
          if (!await prepare()) return
          await latest.current.decisions?.commit()
          await nativeWindow.destroy()
        } catch (error) { report(error) }
        finally { closing = false; localClosing = false; cancel() }
      }))
      keep(await listen<number>('document-exit-started', event => { if (event.payload > finished && request === null) { request = event.payload; prepared = null; start() } }))
      keep(await listen<number>('document-exit-cancelled', event => { if (request === event.payload) cancel() }))
      const declineOverlappingClose = async (id: number) => {
        if (!localClosing) return false
        await invoke('document_exit_ready', { saved: false, requestId: id }).catch(report)
        return true
      }
      keep(await nativeWindow.listen<number>('document-save-before-exit', async event => {
        if (!canPrepare(event.payload)) return
        if (await declineOverlappingClose(event.payload)) return
        if (closing) return
        request = event.payload; closing = true; start()
        try {
          const saved = await prepare()
          if (request !== event.payload) return
          if (saved) prepared = event.payload
          await invoke('document_exit_ready', { saved, requestId: event.payload })
        } catch (error) {
          report(error)
          await invoke('document_exit_ready', { saved: false, requestId: event.payload }).catch(report)
        } finally { closing = false }
      }))
      keep(await nativeWindow.listen<number>('document-commit-before-exit', async event => {
        if (request !== event.payload || prepared !== event.payload || committing === event.payload) return
        committing = event.payload
        try {
          if (committed !== event.payload) await latest.current.decisions?.commit()
          committed = event.payload
          await invoke('document_exit_committed', { saved: true, requestId: event.payload })
        } catch (error) {
          report(error)
          await invoke('document_exit_committed', { saved: false, requestId: event.payload }).catch(report)
        } finally { committing = null }
      }))
    }
    void bind().catch(error => latest.current.reportError(error))
    return () => { disposed = true; setDocumentExitPending(false); document.removeEventListener('keydown', blockKeyboard, true); for (const unlisten of cleanup) unlisten() }
  }, [])
  return exiting
}
