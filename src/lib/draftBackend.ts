import type { FileEntry } from '../types'
import type { DraftAssetLink } from './draftAssetLinks'
import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { StoredDraftSnapshot } from '../models/openDocument'

type Source = StoredDraftSnapshot['source']
const BROWSER_KEY = 'ink:browser-drafts:v1'

function readBrowser(): StoredDraftSnapshot[] {
  const value: unknown = JSON.parse(localStorage.getItem(BROWSER_KEY) ?? '[]')
  if (!Array.isArray(value)) throw new Error('DRAFT_INVALID_STORAGE')
  return value as StoredDraftSnapshot[]
}

/** Browser development adapter only. Native writes always use authenticated IPC. */
export const draftBackend = {
  async create(source: Source): Promise<StoredDraftSnapshot> {
    if (isTauri()) return invoke('create_document_draft', { source })
    const snapshot = { id: crypto.randomUUID(), revision: 0, source }
    localStorage.setItem(BROWSER_KEY, JSON.stringify([...readBrowser(), snapshot]))
    return snapshot
  },
  async restore(): Promise<StoredDraftSnapshot[]> {
    return isTauri() ? invoke('restore_document_drafts') : readBrowser()
  },
  async write(id: string, expected: number, source: Source): Promise<StoredDraftSnapshot> {
    if (isTauri()) return invoke('write_document_draft', { id, expected, source })
    const current = readBrowser()
    if (current.find(item => item.id === id)?.revision !== expected) throw new Error('DRAFT_REVISION_CONFLICT')
    const snapshot = { id, revision: expected + 1, source }
    localStorage.setItem(BROWSER_KEY, JSON.stringify(current.map(item => item.id === id ? snapshot : item)))
    return snapshot
  },
  async discard(id: string, expected: number): Promise<void> {
    if (isTauri()) return invoke('discard_document_draft', { id, expected })
    const drafts = readBrowser()
    if (drafts.find(item => item.id === id)?.revision !== expected) throw new Error('DRAFT_REVISION_CONFLICT')
    localStorage.setItem(BROWSER_KEY, JSON.stringify(drafts.filter(item => item.id !== id)))
  },
  async close(id: string): Promise<void> {
    if (isTauri()) return invoke('close_document_draft', { id })
    localStorage.setItem(BROWSER_KEY, JSON.stringify(readBrowser().filter(item => item.id !== id || item.source.content.trim())))
  },
  async hint(id: string): Promise<string | null> {
    return isTauri() ? invoke('document_draft_save_hint', { id }) : null
  },
  async prepare(id: string, path: string): Promise<DraftSavePlan> {
    if (isTauri()) {
      const canonical = await invoke<string>('authorize_document_file', { path })
      return invoke('prepare_document_draft_save', { id, path: canonical })
    }
    const exists = await mockInvoke('read_document_source', { path }).then(value => typeof value === 'string', () => false)
    return { token: crypto.randomUUID(), path, replace: exists }
  },
  async stage(id: string, data: string): Promise<string> {
    if (!isTauri()) return data
    const asset = await invoke<{ id: string; path: string }>('stage_document_draft_asset', { id, data })
    const url = convertFileSrc(asset.path)
    await invoke('register_document_draft_asset', { id, asset: asset.id, url })
    return url
  },
  async export(id: string, urls: string[]): Promise<DraftAssetLink[]> {
    return isTauri() ? invoke('export_document_draft_assets', { id, urls }) : []
  },
  async commit(id: string, plan: DraftSavePlan, expected: number, content: string, original = content): Promise<void> {
    if (isTauri()) return invoke('commit_document_draft_save', { request: { id, token: plan.token, expected, content, original } })
    await mockInvoke(plan.replace ? 'save_document_source' : 'create_document_source', { path: plan.path, content })
  },
  async finish(id: string, plan: DraftSavePlan, revision: number): Promise<FileEntry> {
    if (isTauri()) return invoke('finish_document_draft_save', { id, token: plan.token, revision })
    const entry = await mockInvoke<FileEntry>('read_file_entry', { path: plan.path })
    localStorage.setItem(BROWSER_KEY, JSON.stringify(readBrowser().filter(item => item.id !== id)))
    return entry
  },
  async writeFile(id: string, path: string, expected: number, source: Source): Promise<StoredDraftSnapshot> {
    if (isTauri()) return invoke('write_managed_document', { id, expected, source })
    await mockInvoke('save_document_source', { path, content: source.content })
    return { id, revision: expected + 1, source }
  },
  async maintain(id: string): Promise<void> {
    if (isTauri()) await invoke('maintain_document_draft', { id })
  },
}

export interface DraftSavePlan { token: string; path: string; replace: boolean }
