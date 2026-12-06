import type { FileEntry } from '../types'

type BrowserRuntime = typeof import('./browser')
let runtime: BrowserRuntime | null = null
let runtimePromise: Promise<BrowserRuntime> | null = null
const pendingUpdates: Array<(loaded: BrowserRuntime) => void> = []

export function isTauri(): boolean {
  if (typeof globalThis !== 'undefined' && typeof (globalThis as { isTauri?: unknown }).isTauri === 'boolean') {
    return Boolean((globalThis as { isTauri?: unknown }).isTauri)
  }

  return typeof window !== 'undefined' && ('__TAURI__' in window || '__TAURI_INTERNALS__' in window)
}

function loadBrowserRuntime(): Promise<BrowserRuntime> {
  runtimePromise ??= import('./browser').then(loaded => {
    runtime = loaded
    for (const update of pendingUpdates.splice(0)) update(loaded)
    return loaded
  }).catch(error => {
    runtimePromise = null
    throw error
  })
  return runtimePromise
}

function updateBrowserRuntime(update: (loaded: BrowserRuntime) => void): void {
  if (runtime) update(runtime)
  else pendingUpdates.push(update)
}

export function addMockEntry(entry: FileEntry, content: string): void {
  updateBrowserRuntime(loaded => loaded.addMockEntry(entry, content))
}

export function updateMockContent(path: string, content: string): void {
  updateBrowserRuntime(loaded => loaded.updateMockContent(path, content))
}

export function trackMockChange(path: string): void {
  updateBrowserRuntime(loaded => loaded.trackMockChange(path))
}

export async function mockInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const handlers = new Map(Object.entries(typeof window === 'undefined' ? {} : window.__mockHandlers ?? {}))
  const override = handlers.get(cmd)
  if (!runtime && override) {
    await new Promise(resolve => setTimeout(resolve, 100))
    return override(args) as T
  }
  return (await loadBrowserRuntime()).mockInvoke<T>(cmd, args)
}
