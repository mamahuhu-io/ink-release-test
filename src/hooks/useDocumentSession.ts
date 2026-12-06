import { useEffect, useEffectEvent, useState } from 'react'
import type { Tab } from './useTabManagement'
import type { FileEntry } from '../types'
import { markStartupPhase } from '../lib/startupPerformance'
import { filePathsMatch } from '../utils/filePathIdentity'

const SESSION_PREFIX = 'markdown-editor:tabs:'

interface DocumentSessionOptions {
  scope: string
  tabs: Tab[]
  activeTabPath: string | null
  enabled: boolean
  entries: FileEntry[]
  isDocumentIndexLoading: boolean
  openDocument: (entry: FileEntry) => Promise<void>
  preloadEditor?: () => unknown
  restoreTabs?: (paths: string[]) => void | Promise<void>
  resolveEntry?: (path: string) => Promise<FileEntry | null>
}

interface SavedSession { paths: string[]; active: string | null }

function orderedSessionPaths(saved: SavedSession, activeFirst = false): string[] {
  const active = saved.active ? [saved.active] : []
  return [...new Set(activeFirst ? [...active, ...saved.paths] : [...saved.paths, ...active])]
}

function sessionPaths(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((path): path is string => typeof path === 'string'))].slice(0, 100)
}

async function resolveSessionEntry(options: DocumentSessionOptions, path: string): Promise<FileEntry | null> {
  const entry = options.entries.find(candidate => candidate.path === path)
  return entry ?? await options.resolveEntry?.(path).catch(() => null) ?? null
}

function readSession(key: string): SavedSession {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!saved || typeof saved !== 'object') return { paths: [], active: null }
    const paths: unknown = Reflect.get(saved, 'paths')
    const active: unknown = Reflect.get(saved, 'active')
    return {
      paths: sessionPaths(paths),
      active: typeof active === 'string' ? active : null,
    }
  } catch { return { paths: [], active: null } }
}

/** A file may be referenced by inactive folder sessions as well as the current one. */
export function renameDocumentSessionPaths(oldPath: string, newPath: string): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
    for (const key of keys) {
      if (!key?.startsWith(SESSION_PREFIX)) continue
      const saved = readSession(key)
      const matches = (path: string | null) => path !== null && filePathsMatch(path, oldPath)
      if (!saved.paths.some(matches) && !matches(saved.active)) continue
      const paths = [...new Set(saved.paths.map(path => matches(path) ? newPath : path))]
      const active = matches(saved.active) ? newPath : saved.active
      localStorage.setItem(key, JSON.stringify({ paths, active }))
    }
  } catch (error) { console.warn('Document session path update failed:', error) }
}

export function useDocumentSession(options: DocumentSessionOptions): boolean {
  const { scope, enabled, isDocumentIndexLoading, tabs, activeTabPath } = options
  const key = `${SESSION_PREFIX}${scope}`
  const [restoredScope, setRestoredScope] = useState<string | null>(null)
  const hasOpenDocument = useEffectEvent(() => Boolean(options.activeTabPath))
  const restore = useEffectEvent(async (cancelled: () => boolean) => {
    if (hasOpenDocument()) return
    const saved = readSession(key)
    const ordered = orderedSessionPaths(saved, true)
    if (ordered.length > 0) options.preloadEditor?.()
    markStartupPhase('last_active_note_restore_started')
    for (const path of ordered) {
      if (cancelled()) return
      const entry = await resolveSessionEntry(options, path)
      if (cancelled()) return
      if (hasOpenDocument()) return
      if (!entry) continue
      await options.openDocument(entry)
      break
    }
    if (cancelled()) return
    await options.restoreTabs?.(orderedSessionPaths(saved))
    markStartupPhase('last_active_note_restored')
  })

  useEffect(() => {
    if (!scope || !enabled || isDocumentIndexLoading || restoredScope === scope) return
    let cancelled = false
    void restore(() => cancelled).catch(error => console.warn('Document session restoration failed:', error)).finally(() => {
      if (!cancelled) setRestoredScope(scope)
    })
    return () => { cancelled = true }
  }, [scope, enabled, isDocumentIndexLoading, restoredScope])

  useEffect(() => {
    if (!enabled || isDocumentIndexLoading || restoredScope !== scope) return
    try {
      localStorage.setItem(key, JSON.stringify({ paths: tabs.map(tab => tab.entry.path), active: activeTabPath }))
    } catch (error) { console.warn('Document session persistence failed:', error) }
  }, [activeTabPath, enabled, isDocumentIndexLoading, key, restoredScope, scope, tabs])
  return restoredScope === scope

}
