import type { FilePath } from '../utils/filePathIdentity'
import { useCallback, useMemo, useState } from 'react'
import type { DocumentWidthMode, Settings, FileEntry } from '../types'
import { trackEvent } from '../lib/telemetry'
import { resolveDocumentWidthMode, toggleDocumentWidthMode } from '../utils/documentWidth'

type MarkdownContent = string

interface EditorTab {
  entry: FileEntry
  content: MarkdownContent
}

interface ActiveTabRequest {
  tabs: EditorTab[]
  activeTabPath: FilePath | null
}

interface CurrentWidthRequest {
  activeTab: EditorTab | null
  defaultDocumentWidth: DocumentWidthMode
  transientDocumentWidths: Record<FilePath, DocumentWidthMode>
}

interface UseDocumentWidthModeOptions {
  tabs: EditorTab[]
  activeTabPath: FilePath | null
  settings: Settings
  saveSettings: (settings: Settings) => Promise<void>

}

function resolveActiveTab({ tabs, activeTabPath }: ActiveTabRequest): EditorTab | null {
  return tabs.find((tab) => tab.entry.path === activeTabPath) ?? null
}

function resolveCurrentWidth({
  activeTab,
  defaultDocumentWidth,
  transientDocumentWidths,
}: CurrentWidthRequest): DocumentWidthMode {
  const path = activeTab?.entry.path
  if (!path) return defaultDocumentWidth
  return resolveDocumentWidthMode((Reflect.get(transientDocumentWidths, path) as DocumentWidthMode | undefined) ?? activeTab.entry.documentWidth, defaultDocumentWidth)
}

export function useDocumentWidthMode({
  tabs,
  activeTabPath,
  settings,
  saveSettings,
}: UseDocumentWidthModeOptions) {
  const [transientDocumentWidths, setTransientDocumentWidths] = useState<Record<FilePath, DocumentWidthMode>>({})
  const activeTab = useMemo(
    () => resolveActiveTab({ tabs, activeTabPath }),
    [activeTabPath, tabs],
  )
  const defaultDocumentWidth = useMemo(
    () => resolveDocumentWidthMode(settings.document_width_mode, null),
    [settings.document_width_mode],
  )
  const documentWidth = useMemo(() => {
    return resolveCurrentWidth({ activeTab, defaultDocumentWidth, transientDocumentWidths })
  }, [activeTab, defaultDocumentWidth, transientDocumentWidths])

  const rememberTransientWidth = useCallback((path: FilePath, mode: DocumentWidthMode) => {
    setTransientDocumentWidths((previous) => {
      if (Reflect.get(previous, path) === mode) return previous
      const next = { ...previous }
      Reflect.set(next, path, mode)
      return next
    })
  }, [])

  const setDocumentWidth = useCallback(async (mode: DocumentWidthMode) => {
    if (!activeTab) return
    rememberTransientWidth(activeTab.entry.path, mode)
    trackEvent('note_width_mode_changed', { mode, scope: 'transient' })
  }, [activeTab, rememberTransientWidth])

  const toggleDocumentWidth = useCallback(() => {
    void setDocumentWidth(toggleDocumentWidthMode(documentWidth))
  }, [documentWidth, setDocumentWidth])

  const setDefaultDocumentWidth = useCallback(async (mode: DocumentWidthMode) => {
    await saveSettings({ ...settings, document_width_mode: mode })
    trackEvent('note_width_default_changed', { mode })
  }, [saveSettings, settings])

  return {
    activeTab,
    defaultDocumentWidth,
    documentWidth,
    setDefaultDocumentWidth,
    setDocumentWidth,
    toggleDocumentWidth,
  }
}
