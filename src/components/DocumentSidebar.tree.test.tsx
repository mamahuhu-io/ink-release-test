import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentSidebar } from './DocumentSidebar'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const entry = (path: string) => normalizeFileEntry({ path: `/docs/${path}`, filename: path.split('/').pop() ?? '' })
const entries = [entry('root.md'), entry('projects/overview.md'), entry('projects/specs/design.md'), entry('other/design.md')]
const folders = [{ path: 'projects', name: 'projects', children: [{ path: 'projects/specs', name: 'specs', children: [] }] }, { path: 'empty', name: 'empty', children: [] }]
const options = { entries, folders, selection: { kind: 'filter', filter: 'all' } as const, onSelect: vi.fn(), documentRootPath: '/docs' }

function expand(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Expand ${name}`, exact: true }))
}

describe('unified document tree', () => {
  it('keeps documents inside collapsed folders and mixes folders and files in one tree', () => {
    render(<DocumentSidebar {...options} />)
    expect(screen.queryByRole('button', { name: 'overview.md', exact: true })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'root.md', exact: true })).toBeInTheDocument()
    expand('projects')
    const rows = within(screen.getByRole('tree')).getAllByRole('treeitem')
    expect(rows.map(row => row.getAttribute('data-tree-path'))).toEqual(['', 'empty', 'other', 'projects', 'projects/specs', 'projects/overview.md', 'root.md'])
    expect(screen.queryByRole('button', { name: 'design.md', exact: true })).not.toBeInTheDocument()
    expand('specs')
    expect(screen.getByRole('button', { name: 'design.md', exact: true })).toBeInTheDocument()
  })

  it('selects without filtering other files, double-clicks to expand, and collapses independently', () => {
    const onSelect = vi.fn()
    render(<DocumentSidebar {...options} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: 'projects', exact: true }))
    expect(screen.getByRole('button', { name: 'projects', exact: true })).toHaveFocus()
    expect(onSelect).toHaveBeenCalledWith({ kind: 'folder', path: 'projects', rootPath: '/docs' })
    expect(screen.queryByRole('button', { name: 'overview.md', exact: true })).not.toBeInTheDocument()
    fireEvent.doubleClick(screen.getByRole('button', { name: 'projects', exact: true }))
    expect(screen.getByRole('button', { name: 'overview.md', exact: true })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'root.md', exact: true })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse projects', exact: true }))
    expect(screen.queryByRole('button', { name: 'overview.md', exact: true })).not.toBeInTheDocument()
  })

  it('searches across folders with relative paths and restores disclosure when cleared', () => {
    render(<DocumentSidebar {...options} />)
    expand('projects')
    const search = screen.getByRole('textbox', { name: 'Search files' })
    fireEvent.change(search, { target: { value: 'design' } })
    expect(screen.queryByRole('tree')).not.toBeInTheDocument()
    expect(screen.getByText('projects/specs/design.md')).toBeInTheDocument()
    expect(screen.getByText('other/design.md')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByRole('button', { name: 'overview.md', exact: true })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'design.md', exact: true })).not.toBeInTheDocument()
  })

  it('reveals and highlights externally activated documents without locking ancestors open', () => {
    const props = { ...options, activeFilePath: '/docs/projects/specs/design.md' }
    const { rerender } = render(<DocumentSidebar {...props} />)
    expect(screen.getByRole('button', { name: 'design.md', exact: true })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByRole('button', { name: 'Collapse projects', exact: true }))
    expect(screen.queryByRole('button', { name: 'design.md', exact: true })).not.toBeInTheDocument()
    rerender(<DocumentSidebar {...props} activeFilePath="/docs/root.md" />)
    expect(screen.getByRole('button', { name: 'root.md', exact: true })).toHaveAttribute('aria-current', 'page')
  })

  it('supports keyboard expansion and return to the parent', () => {
    render(<DocumentSidebar {...options} />)
    const project = screen.getByRole('button', { name: 'projects', exact: true })
    project.focus()
    fireEvent.keyDown(project, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'overview.md', exact: true })).toBeInTheDocument()
    fireEvent.keyDown(project, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'specs', exact: true })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('button', { name: 'specs', exact: true }), { key: 'ArrowLeft' })
    expect(project).toHaveFocus()
  })

  it('keeps external roots out and infers missing ancestor folders from indexed files', () => {
    render(<DocumentSidebar {...options} entries={[...entries, normalizeFileEntry({ path: '/elsewhere/private.md', filename: 'private.md' })]} />)
    expect(screen.queryByText('private.md')).not.toBeInTheDocument()
    expand('other')
    expect(screen.getByRole('button', { name: 'design.md', exact: true })).toBeInTheDocument()
  })
})
