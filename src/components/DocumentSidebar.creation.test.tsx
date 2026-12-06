import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DocumentSidebar } from './DocumentSidebar'

vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ startDragging: vi.fn() }) }))

it('invokes ordinary document creation once from the new-document button', () => {
  const onCreateDocument = vi.fn()
  render(<DocumentSidebar entries={[]} selection={{ kind: 'filter', filter: 'all' }}
    documentRootPath="/docs" onSelect={vi.fn()} onCreateDocument={onCreateDocument} />)
  fireEvent.click(screen.getByRole('button', { name: 'New document', exact: true }))
  expect(onCreateDocument).toHaveBeenCalledExactlyOnceWith()
})
