import { render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import * as Surfaces from './LazyAppSurfaces'

vi.mock('./SearchPanel', () => ({ SearchPanel: ({ open }: { open: boolean }) => <div data-testid="search-controller">{String(open)}</div> }))

it('mounts the search controller on first opening and preserves it on close', async () => {
  expect(Surfaces).toHaveProperty('SearchPanel')
  const { SearchPanel } = Surfaces
  const props = { documentRootPath: '/docs', entries: [], onSelectDocument: vi.fn(), onClose: vi.fn() }
  const { rerender } = render(<SearchPanel {...props} open={false} />)
  expect(screen.queryByTestId('search-controller')).toBeNull()
  rerender(<SearchPanel {...props} open />)
  await waitFor(() => expect(screen.getByTestId('search-controller')).toHaveTextContent('true'))
  rerender(<SearchPanel {...props} open={false} />)
  expect(screen.getByTestId('search-controller')).toHaveTextContent('false')
})
