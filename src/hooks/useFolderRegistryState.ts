import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { RecentFolder } from '../models/documentRoots'
import { loadDocumentLocations } from '../utils/documentLocationsStore'
import { updateDocumentLocations } from '../utils/updateDocumentLocations'

export const DOCUMENT_LOCATIONS_CHANGED_EVENT = 'ink:document-locations-changed'

export interface FolderRegistryState {
  folders: RecentFolder[]
  selectedRoot: string | null
}

type Change = (current: FolderRegistryState) => FolderRegistryState | Promise<FolderRegistryState>

function useRegistryLifecycle(options: {
  apply: (next: FolderRegistryState) => void
  enqueue: (work: () => Promise<void>) => Promise<void>
  readyRef: RefObject<boolean>
  setLoaded: (loaded: boolean) => void
  report: (error: unknown) => void
  loadErrorRef: RefObject<unknown>
}) {
  const { apply, enqueue, readyRef, setLoaded, report, loadErrorRef } = options
  const reportRef = useRef(report)
  useEffect(() => { reportRef.current = report })
  useEffect(() => {
    let cancelled = false
    void enqueue(async () => {
      try {
        const next = await loadDocumentLocations()
        if (cancelled) return
        apply(next)
        readyRef.current = true
      } catch (error) {
        if (!cancelled) { loadErrorRef.current = error; reportRef.current(error) }
      } finally {
        if (!cancelled) setLoaded(true)
      }
    })
    return () => { cancelled = true }
  }, [apply, enqueue, readyRef, loadErrorRef, setLoaded])
}

/** Serializes local intent and reapplies it after a conflicting cross-process write. */
export function useFolderRegistryState(onSelectionChange: () => void, report: (error: unknown) => void) {
  const [state, setState] = useState<FolderRegistryState>({ folders: [], selectedRoot: null })
  const [loaded, setLoaded] = useState(false)
  const stateRef = useRef(state)
  const readyRef = useRef(false)
  const loadErrorRef = useRef<unknown>(null)
  const activeRef = useRef(true)
  useEffect(() => { activeRef.current = true; return () => { activeRef.current = false } }, [])
  const queueRef = useRef(Promise.resolve())
  const onSelectionChangeRef = useRef(onSelectionChange)
  useEffect(() => { onSelectionChangeRef.current = onSelectionChange })

  const apply = useCallback((next: FolderRegistryState) => {
    if (!activeRef.current) return
    const changed = next.selectedRoot !== stateRef.current.selectedRoot
    stateRef.current = next
    setState(next)
    if (changed) onSelectionChangeRef.current()
  }, [])
  const enqueue = useCallback((work: () => Promise<void>) => {
    const result = queueRef.current.then(work)
    queueRef.current = result.catch(() => {})
    return result
  }, [])
  useRegistryLifecycle({ apply, enqueue, readyRef, setLoaded, report, loadErrorRef })

  const update = useCallback((change: Change) => enqueue(async () => {
    if (!readyRef.current) throw loadErrorRef.current
    apply(await updateDocumentLocations(stateRef.current, change))
  }), [apply, enqueue])
  const refresh = useCallback(() => enqueue(async () => {
    const next = await loadDocumentLocations()
    apply({ folders: next.folders, selectedRoot: stateRef.current.selectedRoot })
    readyRef.current = true
  }), [apply, enqueue])
  useEffect(() => {
    const handleRefresh = () => { void refresh().catch(report) }
    window.addEventListener(DOCUMENT_LOCATIONS_CHANGED_EVENT, handleRefresh)
    return () => window.removeEventListener(DOCUMENT_LOCATIONS_CHANGED_EVENT, handleRefresh)
  }, [refresh, report])

  return { recentFolders: state.folders, selectedRoot: state.selectedRoot, loaded, update, refreshFolders: refresh }
}
