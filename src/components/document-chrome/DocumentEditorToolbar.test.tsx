import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentEditorToolbar, type DocumentToolbarModel } from './DocumentEditorToolbar'
import { DocumentChrome, DocumentActionSlot } from './DocumentChrome'
import { normalizeFileEntry } from '../../utils/fileIndexNormalization'

function model(overrides: Partial<DocumentToolbarModel> = {}): DocumentToolbarModel {
  return {
    activeTab: { entry: normalizeFileEntry({ path: '/docs/old.md', filename: 'old.md' }), content: '# New title' },
    effectiveRawMode: false, forceRawMode: false, isHtmlPreview: false, isSheet: false,
    diffMode: false, diffLoading: false, onToggleDiff: vi.fn(), onToggleRaw: vi.fn(), showDiffToggle: false,
    inspectorCollapsed: true, onToggleInspector: vi.fn(), locale: 'en', ...overrides,
  }
}
function open(name: string) { fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false }) }

describe('document action ownership', () => {
  it('renders live editor actions in the tab row and removes stale actions on unmount', () => {
    const initial = model()
    const surface = (visible: boolean) => <DocumentChrome className="app__editor"><header data-testid="top-row"><DocumentActionSlot /></header>{visible && <DocumentEditorToolbar model={initial} />}</DocumentChrome>
    const { rerender } = render(surface(true))
    expect(within(screen.getByTestId('top-row')).getByRole('button', { name: 'Open the raw editor' })).toBeVisible()
    rerender(surface(false))
    expect(screen.queryByRole('button', { name: 'Open the raw editor' })).toBeNull()
  })

  it('switches mode through the existing editor callback', () => {
    const state = model()
    render(<DocumentEditorToolbar model={state} />)
    const toggle = screen.getByRole('button', { name: 'Open the raw editor' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(toggle).not.toHaveAttribute('aria-haspopup')
    fireEvent.click(toggle)
    expect(state.onToggleRaw).toHaveBeenCalledOnce()
  })

  it('returns from source with one click and marks the icon active', () => {
    const state = model({ effectiveRawMode: true })
    render(<DocumentEditorToolbar model={state} />)
    const toggle = screen.getByRole('button', { name: 'Return to the editor' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(toggle)
    expect(state.onToggleRaw).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('offers no rich-text switch for forced source documents', () => {
    render(<DocumentEditorToolbar model={model({ effectiveRawMode: true, forceRawMode: true })} />)
    expect(screen.getByLabelText('Source')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Source' })).toBeNull()
  })

  it('previews title-derived rename and waits for confirmation', () => {
    const rename = vi.fn()
    render(<DocumentEditorToolbar model={model({ onRenameFilename: rename })} />)
    open('Document actions')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename the file to match the title' }))
    expect(screen.getByRole('textbox')).toHaveValue('new-title')
    expect(screen.getByText('New filename: new-title.md')).toBeVisible()
    expect(rename).not.toHaveBeenCalled()
  })
})


it.each([
  { locale: 'en' as const, width: 'normal' as const, action: 'Document actions', widthLabel: 'Use wide document width', pdf: 'Export PDF…' },
  { locale: 'en' as const, width: 'wide' as const, action: 'Document actions', widthLabel: 'Use normal document width', pdf: 'Export PDF…' },
  { locale: 'zh-CN' as const, width: 'normal' as const, action: '文档操作', widthLabel: '使用宽版文档宽度', pdf: '导出 PDF…' },
  { locale: 'zh-CN' as const, width: 'wide' as const, action: '文档操作', widthLabel: '使用常规文档宽度', pdf: '导出 PDF…' },
])('uses shared document labels and preserves menu actions in $locale/$width', ({ locale, width, action, widthLabel, pdf }) => {
  const onToggleDocumentWidth = vi.fn()
  const onExportPdf = vi.fn()
  render(<DocumentEditorToolbar model={model({ locale, documentWidth: width, onToggleDocumentWidth, onExportPdf })} />)
  open(action)
  const toggle = screen.getByRole('menuitemcheckbox', { name: widthLabel })
  expect(toggle).toHaveAttribute('aria-checked', width === 'wide' ? 'true' : 'false')
  fireEvent.click(toggle)
  expect(onToggleDocumentWidth).toHaveBeenCalledOnce()
  expect(onExportPdf).not.toHaveBeenCalled()
  open(action)
  fireEvent.click(screen.getByRole('menuitem', { name: pdf }))
  expect(onExportPdf).toHaveBeenCalledOnce()
  expect(onToggleDocumentWidth).toHaveBeenCalledOnce()
})
