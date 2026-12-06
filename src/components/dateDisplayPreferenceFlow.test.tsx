import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppPreferencesProvider } from '../hooks/useAppPreferences'
import { DocumentList } from './DocumentList'
import {
  buildDocumentListProps,
  makeEntry,
  makeTypeDefinition,
} from '../test-utils/documentListTestUtils'

function renderWithPreferences(ui: ReactElement) {
  return render(
    <TooltipProvider>
      <AppPreferencesProvider dateDisplayFormat="european">
        {ui}
      </AppPreferencesProvider>
    </TooltipProvider>,
  )
}

describe('date display preference flow', () => {
  it('formats document-list date chips from the shared preference provider', () => {
    const entries = [
      makeTypeDefinition('Book', ['Due']),
      makeEntry({
        path: '/vault/book.md',
        filename: 'book.md',
        title: 'Book Note',
        isA: 'Book',
        properties: { Due: '2026-05-11' },
      }),
    ]
    const { props } = buildDocumentListProps({
      entries,
      selection: { kind: 'filter', filter: 'all' },
    })

    renderWithPreferences(<DocumentList {...props} />)

    expect(screen.getByTestId('property-chip-due-0')).toHaveTextContent('11/5/2026')
  })
})
