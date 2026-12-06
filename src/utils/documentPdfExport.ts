import { translate, type AppLocale } from '../lib/i18n'
import { trackDocumentPdfExportFailed, trackDocumentPdfExportStarted } from '../lib/productAnalytics'
import { isTauri } from '../mock-tauri/index'

const PDF_EXTENSION = '.pdf'
const UNSAFE_FILENAME_CHARACTERS = '<>:"/\\|?*'

export type DocumentPdfExportSource = 'breadcrumb' | 'app_command' | 'note_list_context_menu'
export type DocumentPdfExportFailureReason = 'export_unavailable' | 'export_error'

export class DocumentPdfExportUnavailableError extends Error {
  constructor() {
    super('PDF export is not available in this window.')
    this.name = 'DocumentPdfExportUnavailableError'
  }
}

interface DocumentPdfExportOptions {
  canSaveNativePdf?: () => Promise<boolean>
  defaultFilename?: string
  nativePrint?: () => Promise<void>
  nativeSavePdf?: (outputPath: string) => Promise<void>
  print?: () => void | Promise<void>
  saveDialog?: (defaultFilename: string) => Promise<string | null>
  source: DocumentPdfExportSource
  windowObject?: Window
}

type ResolvedPdfExport = {
  run: () => void | Promise<void>
}
type PdfExportResolution = ResolvedPdfExport | 'cancelled' | null

function waitForPrintStyles(windowObject: Window): Promise<void> {
  return new Promise((resolve) => {
    windowObject.requestAnimationFrame(() => {
      windowObject.requestAnimationFrame(() => {
        resolve()
      })
    })
  })
}

function resolvePrintFunction(
  windowObject: Window,
  { print }: Pick<DocumentPdfExportOptions, 'print'>,
): PdfExportResolution {
  if (print) return { run: print }
  return typeof windowObject.print === 'function'
    ? {
        run: () => {
          windowObject.print()
        },
      }
    : null
}

function ensurePdfExtension(path: string): string {
  return path.toLowerCase().endsWith(PDF_EXTENSION) ? path : `${path}${PDF_EXTENSION}`
}

function stripExportableExtension(filename: string): string {
  return filename.replace(/\.(?:html?|markdown|md)$/i, '')
}

function sanitizeFilenameStem(filename: string): string {
  return Array.from(filename, (character) => {
    const codePoint = character.codePointAt(0) ?? 0
    return codePoint < 32 || UNSAFE_FILENAME_CHARACTERS.includes(character) ? '-' : character
  }).join('')
}

export function documentPdfExportFilename(filename = '', locale: AppLocale = 'en'): string {
  const stem = sanitizeFilenameStem(stripExportableExtension(filename)).trim()
  return `${stem || translate(locale, 'document.untitled')}${PDF_EXTENSION}`
}

async function openPdfSaveDialog(defaultFilename: string): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  const outputPath = await save({
    defaultPath: defaultFilename,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  })
  return typeof outputPath === 'string' ? ensurePdfExtension(outputPath) : null
}

async function saveCurrentNativeWebviewPdf(outputPath: string): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('export_current_webview_pdf', { outputPath })
}

async function canSaveCurrentNativeWebviewPdf(): Promise<boolean> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<boolean>('can_export_current_webview_pdf')
}

async function printCurrentNativeWebview(): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('print_current_webview')
}

async function resolveNativePdfExport({
  canSaveNativePdf = canSaveCurrentNativeWebviewPdf,
  defaultFilename = documentPdfExportFilename(),
  nativePrint = printCurrentNativeWebview,
  nativeSavePdf = saveCurrentNativeWebviewPdf,
  saveDialog = openPdfSaveDialog,
}: Pick<
  DocumentPdfExportOptions,
  'canSaveNativePdf' | 'defaultFilename' | 'nativePrint' | 'nativeSavePdf' | 'saveDialog'
>): Promise<PdfExportResolution> {
  if (!(await canSaveNativePdf())) {
    return { run: nativePrint }
  }

  const outputPath = await saveDialog(defaultFilename)
  if (!outputPath) return 'cancelled'

  return {
    run: () => nativeSavePdf(outputPath),
  }
}

async function resolvePdfExport(
  windowObject: Window,
  options: Pick<
    DocumentPdfExportOptions,
    'canSaveNativePdf' | 'defaultFilename' | 'nativePrint' | 'nativeSavePdf' | 'print' | 'saveDialog'
  >,
): Promise<PdfExportResolution> {
  if (isTauri()) return resolveNativePdfExport(options)
  return resolvePrintFunction(windowObject, options)
}

export async function printActiveDocumentAsPdf(options: DocumentPdfExportOptions): Promise<void> {
  const {
    canSaveNativePdf,
    defaultFilename,
    nativePrint,
    nativeSavePdf,
    print,
    saveDialog,
    source,
    windowObject = window,
  } = options
  const exportDocument = await resolvePdfExport(windowObject, {
    canSaveNativePdf,
    defaultFilename,
    nativePrint,
    nativeSavePdf,
    print,
    saveDialog,
  })
  if (exportDocument === 'cancelled') return
  if (!exportDocument) {
    trackDocumentPdfExportFailed(source, 'export_unavailable')
    throw new DocumentPdfExportUnavailableError()
  }

  trackDocumentPdfExportStarted(source)

  try {
    await waitForPrintStyles(windowObject)
    await exportDocument.run()
  } catch (error) {
    trackDocumentPdfExportFailed(source, 'export_error')
    throw error
  }
}
