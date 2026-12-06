import { useCallback, useRef } from 'react'
import type { MutableRefObject } from 'react'
import {
  applyMainWindowSizeConstraints,
  getMainWindowMinWidth,
  useMainWindowSizeConstraints,
} from './useMainWindowSizeConstraints'
import { useViewMode, type ViewMode } from './useViewMode'
import { useZoom } from './useZoom'
import { useBuildNumber } from './useBuildNumber'
import type { useLayoutPanels } from './useLayoutPanels'
import type { DocumentPdfExportSource } from '../utils/documentPdfExport'
import { isWindows } from '../utils/platform'

type FindInDocumentHandler = (options?: { replace?: boolean }) => void
type PdfExportHandler = (source?: DocumentPdfExportSource) => void
type WindowConstraintUpdater = (
  nextSidebarVisible: boolean,
  nextDocumentListVisible: boolean,
  nextInspectorCollapsed?: boolean,
) => void

interface UseAppWindowControlsParams {
  layout: ReturnType<typeof useLayoutPanels>
  windowMode: boolean
}

interface AppWindowActionRefs {
  diffToggleRef: MutableRefObject<() => void>
  findInDocumentRef: MutableRefObject<FindInDocumentHandler | null>
  pdfExportRef: MutableRefObject<PdfExportHandler | null>
  rawToggleRef: MutableRefObject<() => void>
  tableOfContentsToggleRef: MutableRefObject<() => void>
}

interface AppWindowControls {
  buildNumber: string | undefined
  diffToggleRef: MutableRefObject<() => void>
  findInDocumentRef: MutableRefObject<FindInDocumentHandler | null>
  handleCollapseSidebar: () => void
  handleSetViewMode: (mode: ViewMode) => void
  handleToggleInspector: () => void
  documentListVisible: boolean
  pdfExportRef: MutableRefObject<PdfExportHandler | null>
  rawToggleRef: MutableRefObject<() => void>
  sidebarVisible: boolean
  tableOfContentsToggleRef: MutableRefObject<() => void>
  zoom: ReturnType<typeof useZoom>
}

function useAppWindowActionRefs(): AppWindowActionRefs {
  return {
    diffToggleRef: useRef<() => void>(() => { /* Initialized before the action is exposed. */ }),
    findInDocumentRef: useRef<FindInDocumentHandler | null>(null),
    pdfExportRef: useRef<PdfExportHandler | null>(null),
    rawToggleRef: useRef<() => void>(() => { /* Initialized before the action is exposed. */ }),
    tableOfContentsToggleRef: useRef<() => void>(() => { /* Initialized before the action is exposed. */ }),
  }
}

function useMainWindowConstraintUpdater(
  layout: ReturnType<typeof useLayoutPanels>,
  windowMode: boolean,
): WindowConstraintUpdater {
  return useCallback((
    nextSidebarVisible: boolean,
    nextDocumentListVisible: boolean,
    nextInspectorCollapsed: boolean = layout.inspectorCollapsed,
  ) => {
    if (windowMode) return

    const minWidth = getMainWindowMinWidth({
      sidebarVisible: nextSidebarVisible,
      documentListVisible: nextDocumentListVisible,
      inspectorCollapsed: nextInspectorCollapsed,
      sidebarWidth: layout.sidebarWidth,
      documentListWidth: layout.documentListWidth,
      inspectorWidth: layout.inspectorWidth,
    })

    void applyMainWindowSizeConstraints(minWidth, { growToFit: !isWindows() })
      .catch((err: unknown) => { console.warn('[window] Size constraints failed:', err); })
  }, [
    layout.inspectorCollapsed,
    layout.inspectorWidth,
    layout.documentListWidth,
    layout.sidebarWidth,
    windowMode,
  ])
}

export function useAppWindowControls({
  layout,
  windowMode,
}: UseAppWindowControlsParams): AppWindowControls {
  const {
    diffToggleRef,
    findInDocumentRef,
    pdfExportRef,
    rawToggleRef,
    tableOfContentsToggleRef,
  } = useAppWindowActionRefs()

  const { setViewMode, sidebarVisible, documentListVisible } = useViewMode(
    windowMode ? 'editor-only' : undefined,
  )
  const zoom = useZoom()
  const buildNumber = useBuildNumber()
  const updateMainWindowConstraints = useMainWindowConstraintUpdater(layout, windowMode)

  const handleSetViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode)
    updateMainWindowConstraints(mode === 'all', mode !== 'editor-only')
  }, [setViewMode, updateMainWindowConstraints])

  const handleCollapseSidebar = useCallback(() => {
    handleSetViewMode('editor-list')
  }, [handleSetViewMode])

  const handleToggleInspector = useCallback(() => {
    const nextInspectorCollapsed = !layout.inspectorCollapsed
    layout.setInspectorCollapsed(nextInspectorCollapsed)
    updateMainWindowConstraints(sidebarVisible, documentListVisible, nextInspectorCollapsed)
  }, [
    layout,
    documentListVisible,
    sidebarVisible,
    updateMainWindowConstraints,
  ])

  useMainWindowSizeConstraints({
    enabled: !windowMode,
    sidebarVisible,
    documentListVisible,
    inspectorCollapsed: layout.inspectorCollapsed,
    sidebarWidth: layout.sidebarWidth,
    documentListWidth: layout.documentListWidth,
    inspectorWidth: layout.inspectorWidth,
  })

  return {
    buildNumber,
    diffToggleRef,
    findInDocumentRef,
    handleCollapseSidebar,
    handleSetViewMode,
    handleToggleInspector,
    documentListVisible,
    pdfExportRef,
    rawToggleRef,
    sidebarVisible,
    tableOfContentsToggleRef,
    zoom,
  }
}
