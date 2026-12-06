import { fireEvent, render, screen } from '@testing-library/react'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentSidebar } from './DocumentSidebar'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const { invoke, startDragging } = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue(undefined),
  startDragging: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ startDragging }) }))

describe('document browser', () => {
  beforeEach(() => vi.clearAllMocks())

  it('moves the window only from the header background and handles double-click once', () => {
    const onSelect = vi.fn()
    render(<DocumentSidebar entries={[]} selection={{ kind: 'filter', filter: 'all' }} onSelect={onSelect} documentRootPath="/docs" />)
    const folderButton = screen.getByTitle('/docs')
    const header = folderButton.parentElement
    assert.isNotNull(header, 'Folder button must belong to the document header')
    fireEvent.mouseDown(header, { button: 0, detail: 1 })
    fireEvent.mouseDown(header, { button: 0, detail: 2 })
    expect(startDragging).toHaveBeenCalledOnce()
    expect(invoke).toHaveBeenCalledExactlyOnceWith('perform_current_window_titlebar_double_click')
    vi.clearAllMocks()
    const headerContainer = header.parentElement
    assert.isNotNull(headerContainer, 'Document header must have a container')
    for (const target of [folderButton, screen.getByRole('button', { name: 'New document' }), screen.getByRole('textbox'), headerContainer]) {
      fireEvent.mouseDown(target, { button: 0, detail: 1 })
      fireEvent.mouseDown(target, { button: 0, detail: 2 })
    }
    fireEvent.click(folderButton)
    expect(onSelect).toHaveBeenCalledWith({ kind: 'filter', filter: 'all' })
    expect(startDragging).not.toHaveBeenCalled()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('keeps external document roots out of the selected folder tree', () => {
    render(<DocumentSidebar entries={[]} folders={[
      { path: '', name: 'Selected', rootPath: '/docs', children: [] },
      { path: '', name: 'External', rootPath: '/other', children: [] },
    ]} selection={{ kind: 'filter', filter: 'all' }} onSelect={vi.fn()} documentRootPath="/docs" />)
    expect(screen.getByRole('button', { name: 'Selected', exact: true })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'External', exact: true })).not.toBeInTheDocument()
  })

  it('opens files by filename without displaying knowledge types or properties', () => {
    const onSelectDocument = vi.fn()
    const entry = normalizeFileEntry({ path: '/docs/draft.md', filename: 'draft.md', title: 'Hidden title', isA: 'Project' })
    render(<DocumentSidebar entries={[entry]} selection={{ kind: 'filter', filter: 'all' }}
      onSelect={vi.fn()} onSelectDocument={onSelectDocument} documentRootPath="/docs" />)
    fireEvent.click(screen.getByRole('button', { name: 'draft.md' }))
    expect(onSelectDocument).toHaveBeenCalledWith(entry)
    expect(screen.queryByText('Project')).not.toBeInTheDocument()
    expect(screen.queryByText('Hidden title')).not.toBeInTheDocument()
  })
  it.each([
    { locale: 'en' as const, deleteLabel: 'Delete file…' },
    { locale: 'zh-CN' as const, deleteLabel: '删除文件…' },
  ])('uses the shared file deletion label and exact callback path in $locale', ({ locale, deleteLabel }) => {
    const onDeleteFile = vi.fn()
    const entry = normalizeFileEntry({ path: '/docs/draft.md', filename: 'draft.md', title: 'Draft' })
    render(<DocumentSidebar entries={[entry]} selection={{ kind: 'filter', filter: 'all' }}
      onSelect={vi.fn()} onDeleteFile={onDeleteFile} documentRootPath="/docs" locale={locale} />)
    fireEvent.pointerDown(screen.getByRole('button', { name: entry.path, exact: true }), { button: 0, ctrlKey: false })
    fireEvent.click(screen.getByRole('menuitem', { name: deleteLabel, exact: true }))
    expect(onDeleteFile).toHaveBeenCalledExactlyOnceWith(entry.path)
  })

  it('displays empty directories from the filesystem and selects a folder', () => {
    const onSelect = vi.fn()
    render(<DocumentSidebar entries={[]} folders={[{ path: 'empty', name: 'empty', children: [] }]}
      selection={{ kind: 'filter', filter: 'all' }} onSelect={onSelect} documentRootPath="/docs" />)
    fireEvent.click(screen.getByRole('button', { name: 'empty', exact: true }))
    expect(onSelect).toHaveBeenCalledWith({ kind: 'folder', path: 'empty', rootPath: '/docs' })
  })

  it('limits pending feedback to the file list and keeps the search input mounted', () => {
    const options = { entries: [], selection: { kind: 'filter', filter: 'all' } as const, onSelect: vi.fn(), documentRootPath: '/docs' }
    const { rerender } = render(<DocumentSidebar {...options} loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    const search = screen.getByRole('textbox', { name: 'Search files' })
    fireEvent.change(search, { target: { value: 'draft' } })
    rerender(<DocumentSidebar {...options} loading={false} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(search).toHaveValue('draft')
    expect(screen.getByRole('textbox', { name: 'Search files' })).toBe(search)
  })

})
