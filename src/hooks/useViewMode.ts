import { useState, useCallback, useEffect } from 'react'
import { getAppStorageItem } from '../constants/appStorage'
import { getDocumentRootPreferences, updateDocumentRootPreferencesField, subscribeDocumentRootPreferences } from '../utils/documentRootPreferencesStore'

export type ViewMode = 'editor-only' | 'editor-list' | 'all'

function isViewMode(v: string | null | undefined): v is ViewMode {
  return v === 'editor-only' || v === 'editor-list' || v === 'all'
}

function loadViewMode(): ViewMode {
  const stored = getDocumentRootPreferences().view_mode
  if (isViewMode(stored)) return stored
  // Fallback to localStorage during initial load (before document root preferences is ready)
  const ls = getAppStorageItem('viewMode')
  if (isViewMode(ls)) return ls
  return 'all'
}

export function useViewMode(initialOverride?: ViewMode) {
  const [viewMode, setViewModeState] = useState<ViewMode>(initialOverride ?? loadViewMode)

  // Re-sync when document root preferences becomes available
  useEffect(() => {
    return subscribeDocumentRootPreferences(() => {
      const stored = getDocumentRootPreferences().view_mode
      if (isViewMode(stored)) setViewModeState(stored)
    })
  }, [])

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode)
    updateDocumentRootPreferencesField('view_mode', mode)
  }, [])

  const sidebarVisible = viewMode === 'all'
  const documentListVisible = viewMode === 'all' || viewMode === 'editor-list'

  return { viewMode, setViewMode, sidebarVisible, documentListVisible }
}
