import { loadLocale } from '../lib/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  documentPdfExportFilename,
  printActiveDocumentAsPdf,
} from './documentPdfExport'
import {
  trackDocumentPdfExportFailed,
  trackDocumentPdfExportStarted,
} from '../lib/productAnalytics'

const tauriRuntimeMock = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: tauriRuntimeMock.isTauri,
}))

vi.mock('../lib/productAnalytics', () => ({
  trackDocumentPdfExportFailed: vi.fn(),
  trackDocumentPdfExportStarted: vi.fn(),
}))

let requestAnimationFrameSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  tauriRuntimeMock.isTauri.mockReturnValue(false)
  requestAnimationFrameSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0)
    return 1
  })
})

afterEach(() => {
  vi.clearAllMocks()
  requestAnimationFrameSpy.mockRestore()
})

describe('document PDF export', () => {
  it('opens the browser print dialog and records the export action', async () => {
    const print = vi.fn()

    await printActiveDocumentAsPdf({ print, source: 'breadcrumb' })

    expect(print).toHaveBeenCalledOnce()
    expect(trackDocumentPdfExportStarted).toHaveBeenCalledWith('breadcrumb')
  })

  it('saves the current native webview to a chosen PDF path inside Tauri', async () => {
    tauriRuntimeMock.isTauri.mockReturnValue(true)
    const nativeSavePdf = vi.fn().mockResolvedValue(undefined)

    await printActiveDocumentAsPdf({
      canSaveNativePdf: vi.fn().mockResolvedValue(true),
      defaultFilename: 'Project Plan.pdf',
      nativeSavePdf,
      saveDialog: vi.fn().mockResolvedValue('/tmp/project-plan.pdf'),
      source: 'app_command',
    })

    expect(nativeSavePdf).toHaveBeenCalledWith('/tmp/project-plan.pdf')
    expect(trackDocumentPdfExportStarted).toHaveBeenCalledWith('app_command')

  })

  it('does nothing when the native save dialog is cancelled', async () => {
    tauriRuntimeMock.isTauri.mockReturnValue(true)
    const nativeSavePdf = vi.fn()

    await printActiveDocumentAsPdf({
      canSaveNativePdf: vi.fn().mockResolvedValue(true),
      nativeSavePdf,
      saveDialog: vi.fn().mockResolvedValue(null),
      source: 'breadcrumb',
    })

    expect(nativeSavePdf).not.toHaveBeenCalled()
    expect(trackDocumentPdfExportStarted).not.toHaveBeenCalled()
  })

  it('falls back to the native print dialog when direct PDF saving is unsupported', async () => {
    tauriRuntimeMock.isTauri.mockReturnValue(true)
    const nativePrint = vi.fn().mockResolvedValue(undefined)
    const nativeSavePdf = vi.fn()
    const saveDialog = vi.fn()

    await printActiveDocumentAsPdf({
      canSaveNativePdf: vi.fn().mockResolvedValue(false),
      nativePrint,
      nativeSavePdf,
      saveDialog,
      source: 'app_command',
    })

    expect(nativePrint).toHaveBeenCalledOnce()
    expect(nativeSavePdf).not.toHaveBeenCalled()
    expect(saveDialog).not.toHaveBeenCalled()
    expect(trackDocumentPdfExportStarted).toHaveBeenCalledWith('app_command')
  })

  it('tracks failed printing and allows a later retry', async () => {
    const error = new Error('print failed')

    await expect(printActiveDocumentAsPdf({
      print: () => { throw error },
      source: 'app_command',
    })).rejects.toThrow(error)

    expect(trackDocumentPdfExportFailed).toHaveBeenCalledWith('app_command', 'export_error')

    const retry = vi.fn()
    await printActiveDocumentAsPdf({ print: retry, source: 'app_command' })
    expect(retry).toHaveBeenCalledOnce()
  })

  it('builds safe default PDF filenames from markdown filenames', () => {
    expect(documentPdfExportFilename('Project Plan.md')).toBe('Project Plan.pdf')
    expect(documentPdfExportFilename('unsafe:/name.markdown')).toBe('unsafe--name.pdf')
  })

  it('replaces a standalone HTML extension in the default PDF filename', () => {
    expect(documentPdfExportFilename('status.html')).toBe('status.pdf')
    expect(documentPdfExportFilename('legacy.HTM')).toBe('legacy.pdf')
  })
})


it('uses localized document fallback names only when the source filename is empty', async () => {
  await loadLocale('zh-CN')
  expect(documentPdfExportFilename()).toBe('Untitled document.pdf')
  expect(documentPdfExportFilename('', 'zh-CN')).toBe('未命名文档.pdf')
  expect(documentPdfExportFilename('User note.md', 'zh-CN')).toBe('User note.pdf')
})
