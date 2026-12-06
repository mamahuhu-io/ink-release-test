import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DocumentFolderMenu } from './DocumentFolderMenu'

it('opens ordinary folders without knowledge templates or workspace settings', () => {
  const onOpenFolder = vi.fn()
  render(<DocumentFolderMenu recentFolders={[]} documentRootPath="/docs" onSelectFolder={vi.fn()} onOpenFolder={onOpenFolder} />)
  fireEvent.click(screen.getByRole('button', { name: 'Files' }))
  fireEvent.click(screen.getByRole('button', { name: 'Open folder' }))
  expect(onOpenFolder).toHaveBeenCalledOnce()
  expect(screen.queryByText(/Getting Started|Manage vaults/)).not.toBeInTheDocument()
})
