import { useEffect, useCallback, useSyncExternalStore } from 'react'
import type { DocumentRootPreferences } from '../types'
import { initStatusColors } from '../utils/statusStyles'
import { initTagColors } from '../utils/tagStyles'
import { initDisplayModeOverrides } from '../utils/propertyTypes'
import {
  getDocumentRootPreferences,
  bindDocumentRootPreferencesStore,
  resetDocumentRootPreferencesStore,
  updateDocumentRootPreferencesField,
  subscribeDocumentRootPreferences,
} from '../utils/documentRootPreferencesStore'
import { DEFAULT_AI_AGENT_PERMISSION_MODE } from '../lib/aiAgentPermissionMode'

const STORAGE_PREFIX = 'ink:document-root-preferences:'

function storageKey(documentRootPath: string): string {
  return `${STORAGE_PREFIX}${documentRootPath}`
}

function loadFromStorage(documentRootPath: string): DocumentRootPreferences {
  const DEFAULT: DocumentRootPreferences = {
    zoom: null, view_mode: null, editor_mode: null, document_layout: null,
    git_setup_preference: 'prompt',
    ai_agent_permission_mode: DEFAULT_AI_AGENT_PERMISSION_MODE,
    tag_colors: null, status_colors: null, property_display_modes: null,
    allNotes: null,
  }
  try {
    const raw = localStorage.getItem(storageKey(documentRootPath))
    if (!raw) return DEFAULT
    return { ...DEFAULT, ...JSON.parse(raw) }
  } catch {
    return DEFAULT
  }
}

function saveToStorage(documentRootPath: string, config: DocumentRootPreferences): void {
  try {
    localStorage.setItem(storageKey(documentRootPath), JSON.stringify(config))
  } catch (err) {
    console.warn('Failed to save document root preferences:', err)
  }
}

function applyToModules(c: DocumentRootPreferences): void {
  initStatusColors(c.status_colors ?? {})
  initTagColors(c.tag_colors ?? {})
  initDisplayModeOverrides(c.property_display_modes ?? {})
}

export function useDocumentRootPreferences(documentRootPath: string) {
  const config = useSyncExternalStore(subscribeDocumentRootPreferences, getDocumentRootPreferences, getDocumentRootPreferences)

  useEffect(() => {
    resetDocumentRootPreferencesStore()

    const loaded = loadFromStorage(documentRootPath)
    bindDocumentRootPreferencesStore(loaded, (c) => saveToStorage(documentRootPath, c))
    applyToModules(loaded)

    return () => resetDocumentRootPreferencesStore()
  }, [documentRootPath])

  const update = useCallback(<K extends keyof DocumentRootPreferences>(key: K, value: DocumentRootPreferences[K]) => {
    updateDocumentRootPreferencesField(key, value)
    // Re-apply to modules for color/property changes
    const next = getDocumentRootPreferences()
    applyToModules(next)
  }, [])

  return { config, updateConfig: update }
}
