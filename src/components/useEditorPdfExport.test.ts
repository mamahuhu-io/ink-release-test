import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { trackDocumentPdfExportFailed } from '../lib/productAnalytics'
import { printActiveDocumentAsPdf } from '../utils/documentPdfExport'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { useEditorPdfExport } from './useEditorPdfExport'

vi.mock('../lib/productAnalytics', () => ({ trackDocumentPdfExportFailed: vi.fn() }))
vi.mock('../utils/documentPdfExport', () => ({
  documentPdfExportFilename: vi.fn(),
  printActiveDocumentAsPdf: vi.fn(),
}))

describe('unavailable document PDF export', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    { locale: 'en' as const, message: 'Open a Markdown document before exporting a PDF.' },
    { locale: 'zh-CN' as const, message: '请先打开 Markdown 文档，再导出 PDF。' },
  ])('reports the localized prerequisite without changing modes or printing in $locale', ({ locale, message }) => {
    const onToast = vi.fn()
    const handleToggleDiffExclusive = vi.fn()
    const handleToggleRawExclusive = vi.fn()
    const { result } = renderHook(() => useEditorPdfExport({
      activeTab: null, locale, onToast, diffMode: true, rawMode: true,
      handleToggleDiffExclusive, handleToggleRawExclusive,
    }))
    act(() => result.current('app_command'))
    expect(onToast).toHaveBeenCalledExactlyOnceWith(message)
    expect(trackDocumentPdfExportFailed).toHaveBeenCalledExactlyOnceWith('app_command', 'export_unavailable')
    expect(handleToggleDiffExclusive).not.toHaveBeenCalled()
    expect(handleToggleRawExclusive).not.toHaveBeenCalled()
    expect(printActiveDocumentAsPdf).not.toHaveBeenCalled()
  })

  it('keeps unsupported binary files out of the PDF export path', () => {
    const onToast = vi.fn()
    const binary = normalizeFileEntry({ path: '/documents/archive.zip', filename: 'archive.zip', fileKind: 'binary' })
    const { result } = renderHook(() => useEditorPdfExport({
      activeTab: { entry: binary }, onToast, diffMode: false, rawMode: false,
      handleToggleDiffExclusive: vi.fn(), handleToggleRawExclusive: vi.fn(),
    }))
    act(() => result.current())
    expect(onToast).toHaveBeenCalledExactlyOnceWith('Open a Markdown document before exporting a PDF.')
    expect(printActiveDocumentAsPdf).not.toHaveBeenCalled()
  })
})
