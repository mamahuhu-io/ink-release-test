import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListView } from './DocumentListViews'

const renderItem = () => <div>Document</div>

describe('current document list empty states', () => {
  it('shows the ordinary document empty state', () => {
    render(<ListView searched={[]} query="" renderItem={renderItem} />)
    expect(screen.getByText('No documents found')).toBeInTheDocument()
  })

  it('shows a search empty state', () => {
    render(<ListView searched={[]} query="report" renderItem={renderItem} />)
    expect(screen.getByText('No matching files')).toBeInTheDocument()
  })

  it('keeps Changes empty and failed loading distinct', () => {
    const { rerender } = render(<ListView searched={[]} query="" renderItem={renderItem} isChangesView />)
    expect(screen.getByText('No pending changes')).toBeInTheDocument()
    rerender(<ListView searched={[]} query="" renderItem={renderItem} isChangesView changesError="Repository unavailable" />)
    expect(screen.getByText(/Repository unavailable/)).toBeInTheDocument()
    expect(screen.queryByText('No pending changes')).not.toBeInTheDocument()
  })
})
