import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { assert, describe, expect, it, vi } from 'vitest'
import { DocumentSidebar } from './DocumentSidebar'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const options = { entries: [normalizeFileEntry({ path: '/docs/root.md', filename: 'root.md' })],
  folders: [{ name: 'empty', path: 'empty', children: [] }],
  selection: { kind: 'folder', path: 'empty', rootPath: '/docs' } as const,
  onSelect: vi.fn(), documentRootPath: '/docs' }

describe('document tree file actions', () => {
  it('creates under the selected folder and keeps the form open on rejected names', async () => {
    const onCreateFolder = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<DocumentSidebar {...options} onCreateFolder={onCreateFolder} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create folder', exact: true }))
    const input = screen.getByTestId('new-folder-input')
    fireEvent.change(input, { target: { value: 'new-child' } })
    const form = input.closest('form')
    assert.isNotNull(form, 'New folder input must belong to a form')
    fireEvent.submit(form)
    await waitFor(() => expect(onCreateFolder).toHaveBeenCalledWith('new-child', { path: 'empty', rootPath: '/docs' }))
    expect(input).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Create folder', exact: true }))
    await waitFor(() => expect(screen.queryByTestId('new-folder-input')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Collapse empty', exact: true })).toBeInTheDocument()
  })

  it('renames from the folder context menu instead of double-click', () => {
    const onStartRenameFolder = vi.fn()
    render(<DocumentSidebar {...options} onStartRenameFolder={onStartRenameFolder} />)
    const folder = screen.getByRole('button', { name: 'empty', exact: true })
    fireEvent.doubleClick(folder)
    expect(onStartRenameFolder).not.toHaveBeenCalled()
    fireEvent.contextMenu(folder)
    fireEvent.click(screen.getByRole('button', { name: 'Rename folder...', exact: true }))
    expect(onStartRenameFolder).toHaveBeenCalledWith('empty')
  })

  it('opens a file from the tree', async () => {
    const onSelectDocument = vi.fn()
    render(<DocumentSidebar {...options} onSelectDocument={onSelectDocument} />)
    fireEvent.click(screen.getByRole('button', { name: 'root.md', exact: true }))
    expect(onSelectDocument).toHaveBeenCalledWith(options.entries[0])
  })
})
