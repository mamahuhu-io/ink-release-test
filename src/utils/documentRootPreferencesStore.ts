import type { DocumentRootPreferences } from '../types'
import {
  DEFAULT_AI_AGENT_PERMISSION_MODE,
  normalizeAiAgentPermissionMode,
} from '../lib/aiAgentPermissionMode'

type SaveFn = (config: DocumentRootPreferences) => void
type Listener = () => void

const DEFAULT_CONFIG: DocumentRootPreferences = {
  zoom: null, view_mode: null, editor_mode: null, document_layout: null,
  git_setup_preference: 'prompt',
  ai_agent_permission_mode: DEFAULT_AI_AGENT_PERMISSION_MODE,
  tag_colors: null, status_colors: null, property_display_modes: null,
  allNotes: null,
}

let config: DocumentRootPreferences = DEFAULT_CONFIG
let saveFn: SaveFn | null = null
const listeners: Set<Listener> = new Set()

export function getDocumentRootPreferences(): DocumentRootPreferences {
  return config
}

export function bindDocumentRootPreferencesStore(initial: DocumentRootPreferences, save: SaveFn): void {
  config = normalizeDocumentRootPreferences(initial)
  saveFn = save
  notify()
}

export function resetDocumentRootPreferencesStore(): void {
  config = DEFAULT_CONFIG
  saveFn = null
  notify()
}

export function updateDocumentRootPreferencesField<K extends keyof DocumentRootPreferences>(key: K, value: DocumentRootPreferences[K]): void {
  config = normalizeDocumentRootPreferences({ ...config, [key]: value })
  saveFn?.(config)
  notify()
}

export function subscribeDocumentRootPreferences(listener: Listener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function notify(): void {
  for (const fn of listeners) fn()
}

function normalizeDocumentRootPreferences(next: DocumentRootPreferences): DocumentRootPreferences {
  const stored = new Map(Object.entries(next))
  const current = Object.fromEntries(Object.entries(DEFAULT_CONFIG).map(([key, fallback]) => [
    key, stored.get(key) ?? fallback,
  ])) as DocumentRootPreferences
  return {
    ...current,
    git_setup_preference: next.git_setup_preference === 'never' ? 'never' : 'prompt',
    ai_agent_permission_mode: normalizeAiAgentPermissionMode(next.ai_agent_permission_mode),
  }
}
