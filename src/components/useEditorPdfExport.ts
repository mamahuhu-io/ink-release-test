import { useCallback, useEffect, useState, type MutableRefObject } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import { trackDocumentPdfExportFailed } from '../lib/productAnalytics'
import { documentPdfExportFilename, printActiveDocumentAsPdf, type DocumentPdfExportSource } from '../utils/documentPdfExport'
import type { FileEntry } from '../types'
import { isMarkdownEntry } from '../utils/typeDefinitions'
import { isHtmlFileEntry } from '../utils/filePreview'

interface EditorPdfExportTab {
  entry: FileEntry
}

interface UseEditorPdfExportParams {
  activeTab: EditorPdfExportTab | null
  diffMode: boolean
  handleToggleDiffExclusive: () => void | Promise<void>
  handleToggleRawExclusive: () => void
  locale?: AppLocale
  onToast?: (message: string | null) => void
  pdfExportRef?: MutableRefObject<((source?: DocumentPdfExportSource) => void) | null>
  rawMode: boolean
}

interface PreparePdfExportModeParams {
  diffMode: boolean
  handleToggleDiffExclusive: () => void | Promise<void>
  handleToggleRawExclusive: () => void
  rawMode: boolean
  setPendingSource: (source: DocumentPdfExportSource | null) => void
  source: DocumentPdfExportSource
}

interface PdfExportErrorParams {
  error: unknown
  locale: AppLocale
  onToast?: (message: string | null) => void
}

interface PendingPdfExportParams {
  activeTab: EditorPdfExportTab | null
  diffMode: boolean
  locale: AppLocale
  onToast?: (message: string | null) => void
  pendingSource: DocumentPdfExportSource | null
  rawMode: boolean
  setPendingSource: (source: DocumentPdfExportSource | null) => void
}

function isPdfExportableTab(activeTab: EditorPdfExportTab | null): activeTab is EditorPdfExportTab {
  return Boolean(activeTab && (isMarkdownEntry(activeTab.entry) || isHtmlFileEntry(activeTab.entry)))
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function reportPdfExportError({ error, locale, onToast }: PdfExportErrorParams): void {
  onToast?.(
    translate(locale, 'editor.exportPdf.failed', {
      error: errorMessage(error),
    }),
  )
}

async function preparePdfExportMode({
  diffMode,
  handleToggleDiffExclusive,
  handleToggleRawExclusive,
  rawMode,
  setPendingSource,
  source,
}: PreparePdfExportModeParams): Promise<void> {
  if (diffMode) await Promise.resolve(handleToggleDiffExclusive())
  if (rawMode) handleToggleRawExclusive()
  setPendingSource(source)
}

function usePendingPdfExport({
  activeTab,
  diffMode,
  locale,
  onToast,
  pendingSource,
  rawMode,
  setPendingSource,
}: PendingPdfExportParams): void {
  useEffect(() => {
    if (!pendingSource || diffMode || rawMode || !isPdfExportableTab(activeTab)) return

    let cancelled = false
    const defaultFilename = documentPdfExportFilename(activeTab.entry.filename, locale)

    void printActiveDocumentAsPdf({ defaultFilename, source: pendingSource })
      .catch((error: unknown) => {
        if (!cancelled) reportPdfExportError({ error, locale, onToast })
      })
      .finally(() => {
        if (!cancelled) setPendingSource(null)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, diffMode, locale, onToast, pendingSource, rawMode, setPendingSource])
}

function useRegisteredPdfExportHandler(
  pdfExportRef: MutableRefObject<((source?: DocumentPdfExportSource) => void) | null> | undefined,
  exportDocumentAsPdf: (source?: DocumentPdfExportSource) => void,
): void {
  useEffect(() => {
    if (!pdfExportRef) return undefined

    pdfExportRef.current = exportDocumentAsPdf
    return () => {
      if (pdfExportRef.current === exportDocumentAsPdf) {
        pdfExportRef.current = null
      }
    }
  }, [exportDocumentAsPdf, pdfExportRef])
}

export function useEditorPdfExport(options: UseEditorPdfExportParams): (source?: DocumentPdfExportSource) => void {
  const {
    activeTab,
    diffMode,
    handleToggleDiffExclusive,
    handleToggleRawExclusive,
    locale = 'en',
    onToast,
    pdfExportRef,
    rawMode,
  } = options
  const [pendingSource, setPendingSource] = useState<DocumentPdfExportSource | null>(null)

  const exportDocumentAsPdf = useCallback(
    (source: DocumentPdfExportSource = 'breadcrumb') => {
    if (!isPdfExportableTab(activeTab)) {
      trackDocumentPdfExportFailed(source, 'export_unavailable')
      onToast?.(translate(locale, 'editor.exportPdf.unavailable'))
      return
    }

    void preparePdfExportMode({
      diffMode,
      handleToggleDiffExclusive,
      handleToggleRawExclusive,
      rawMode,
      setPendingSource,
      source,
      }).catch((error: unknown) => {
      reportPdfExportError({ error, locale, onToast })
    })
    },
    [activeTab, diffMode, handleToggleDiffExclusive, handleToggleRawExclusive, locale, onToast, rawMode],
  )

  usePendingPdfExport({
    activeTab,
    diffMode,
    locale,
    onToast,
    pendingSource,
    rawMode,
    setPendingSource,
  })
  useRegisteredPdfExportHandler(pdfExportRef, exportDocumentAsPdf)

  return exportDocumentAsPdf
}
