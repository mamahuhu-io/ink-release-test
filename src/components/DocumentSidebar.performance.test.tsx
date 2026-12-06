import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DocumentSidebar } from './DocumentSidebar'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

it('limits mounted file rows and can search and open a document outside the initial viewport', () => {
  const entries = Array.from({ length: 1000 }, (_, i) => normalizeFileEntry({ path: `/docs/file-${i}.md`, filename: `file-${i}.md` }))
  const onSelectDocument = vi.fn()
  render(<DocumentSidebar entries={entries} selection={{ kind: 'filter', filter: 'all' }} onSelect={vi.fn()} onSelectDocument={onSelectDocument} documentRootPath="/docs" />)
  expect(screen.getAllByRole('button').length).toBeLessThan(250)
  fireEvent.change(screen.getByRole('textbox', { name: 'Search files' }), { target: { value: 'file-555.md' } })
  fireEvent.click(screen.getByRole('button', { name: 'file-555.md' }))
  expect(onSelectDocument).toHaveBeenCalledWith(entries[555])
})
