import { useEffect } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isWindows } from '../utils/platform'

const MAIN_WINDOW_MIN_HEIGHT = 400
const EDITOR_ONLY_MAIN_WINDOW_MIN_WIDTH = 480
const MAIN_WINDOW_SIDEBAR_MIN_WIDTH = 220
const MAIN_WINDOW_DOCUMENT_LIST_MIN_WIDTH = 220
const MAIN_WINDOW_INSPECTOR_MIN_WIDTH = 240

export type MainWindowPaneVisibility = {
  sidebarVisible: boolean
  documentListVisible: boolean
  inspectorCollapsed: boolean
  sidebarWidth?: number
  documentListWidth?: number
  inspectorWidth?: number
}

export function getMainWindowMinWidth({
  sidebarVisible,
  documentListVisible,
  inspectorCollapsed,
  sidebarWidth,
  documentListWidth,
  inspectorWidth,
}: MainWindowPaneVisibility): number {
  let minWidth = EDITOR_ONLY_MAIN_WINDOW_MIN_WIDTH

  if (sidebarVisible) minWidth += getPaneWidth(sidebarWidth, MAIN_WINDOW_SIDEBAR_MIN_WIDTH)
  if (documentListVisible) minWidth += getPaneWidth(documentListWidth, MAIN_WINDOW_DOCUMENT_LIST_MIN_WIDTH)
  if (!inspectorCollapsed) minWidth += getPaneWidth(inspectorWidth, MAIN_WINDOW_INSPECTOR_MIN_WIDTH)

  return minWidth
}

function getPaneWidth(width: number | undefined, minimum: number): number {
  return typeof width === 'number' && Number.isFinite(width)
    ? Math.max(minimum, Math.round(width))
    : minimum
}

type MainWindowSizeConstraintsOptions = MainWindowPaneVisibility & {
  enabled?: boolean
}

export async function applyMainWindowSizeConstraints(
  minWidth: number,
  options: { growToFit?: boolean } = {},
): Promise<void> {
  await invoke('update_current_window_min_size', {
    minWidth,
    minHeight: MAIN_WINDOW_MIN_HEIGHT,
    growToFit: options.growToFit ?? true,
  })
}

export function useMainWindowSizeConstraints({
  enabled = true,
  sidebarVisible,
  documentListVisible,
  inspectorCollapsed,
  sidebarWidth,
  documentListWidth,
  inspectorWidth,
}: MainWindowSizeConstraintsOptions): void {
  const minWidth = getMainWindowMinWidth({
    sidebarVisible,
    documentListVisible,
    inspectorCollapsed,
    sidebarWidth,
    documentListWidth,
    inspectorWidth,
  })

  useEffect(() => {
    if (!enabled) return

    let cancelled = false

    void (async () => {
      if (cancelled) return
      await applyMainWindowSizeConstraints(minWidth, { growToFit: !isWindows() })
    })().catch((err) => console.warn('[window] Size constraints failed:', err))

    return () => {
      cancelled = true
    }
  }, [enabled, minWidth])
}
