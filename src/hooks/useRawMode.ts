import { useState, useCallback, useEffect } from 'react'
import { getDocumentRootPreferences, updateDocumentRootPreferencesField, subscribeDocumentRootPreferences } from '../utils/documentRootPreferencesStore'
import { trackEvent } from '../lib/telemetry'

interface UseRawModeParams {
  forceRaw?: boolean
  activeTabPath: string | null
  /** Flush pending WYSIWYG edits to disk before entering raw mode. */
  onFlushPending?: () => Promise<boolean>
  /** Called synchronously before raw mode is deactivated, so the caller can
   *  flush any debounced raw-editor content into tab state. */
  onBeforeRawEnd?: () => void
}

function loadEditorMode(): boolean {
  return getDocumentRootPreferences().editor_mode === 'raw'
}

/**
 * Manages raw editor mode state.
 * The mode preference persists across tab switches and is stored in document root preferences.
 */
export function useRawMode({ activeTabPath, onFlushPending, onBeforeRawEnd, forceRaw = false }: UseRawModeParams) {
  const [rawEnabled, setRawEnabled] = useState(loadEditorMode)

  // Re-sync when document root preferences becomes available (e.g. after initial load)
  useEffect(() => {
    return subscribeDocumentRootPreferences(() => {
      const stored = getDocumentRootPreferences().editor_mode
      setRawEnabled(stored === 'raw')
    })
  }, [])

  const rawMode = (rawEnabled || forceRaw) && activeTabPath !== null

  const handleToggleRaw = useCallback(async () => {
    if (forceRaw) return
    trackEvent('raw_mode_toggled')
    if (rawEnabled) {
      onBeforeRawEnd?.()
      setRawEnabled(false)
      updateDocumentRootPreferencesField('editor_mode', 'preview')
    } else {
      await onFlushPending?.()
      setRawEnabled(true)
      updateDocumentRootPreferencesField('editor_mode', 'raw')
    }
  }, [rawEnabled, onFlushPending, onBeforeRawEnd, forceRaw])

  return { rawMode, handleToggleRaw }
}
