import { useEffect, useLayoutEffect, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { isTauri } from '../mock-tauri/index'

export const INDIVIDUAL_DOCUMENT_CHANGED = 'individual-document-files-changed'

/** Replace this window's exact-file subscription without racing older cleanups. */
export function useIndividualFileWatcher(paths: readonly string[], refresh: (paths: string[]) => Promise<void>) {
  const latest = useRef(refresh)
  const commands = useRef(Promise.resolve())
  const refreshes = useRef(Promise.resolve())
  const key = JSON.stringify([...new Set(paths)].sort())
  useLayoutEffect(() => { latest.current = refresh }, [refresh])
  useEffect(() => {
    if (!isTauri()) return
    const watched: string[] = JSON.parse(key)
    let disposed = false
    let unlisten: (() => void) | undefined
    const configure = (files: string[]) => {
      commands.current = commands.current.then(async () => {
        await invoke('watch_individual_documents', { paths: files })
      }).catch(error => console.warn('Individual document watcher configuration failed:', error))
    }
    void listen<string[]>(INDIVIDUAL_DOCUMENT_CHANGED, event => {
      if (disposed) return
      const changed = event.payload.filter(path => watched.includes(path))
      refreshes.current = refreshes.current.then(async () => {
        if (!disposed) await latest.current(changed)
      }).catch(error => console.warn('Individual document refresh failed:', error))
    }).then(stop => {
      if (disposed) { stop(); return }
      unlisten = stop
      configure(watched)
    }).catch(error => console.warn('Individual document event subscription failed:', error))
    return () => {
      disposed = true
      unlisten?.()
      configure([])
    }
  }, [key])
}
