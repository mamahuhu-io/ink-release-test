import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { DocumentTitleIcon } from './DocumentTitleIcon'

describe('NoteTitleIcon', () => {
  it('renders a single emoji icon as text', () => {
    render(<DocumentTitleIcon icon="🚀" testId="document-title-icon" />)

    expect(screen.getByTestId('document-title-icon')).toHaveTextContent('🚀')
  })

  it('renders a Phosphor icon when the name is recognized', () => {
    const { container } = render(<DocumentTitleIcon icon="cooking pot" testId="document-title-icon" className="mr-1" />)

    const icon = screen.getByTestId('document-title-icon')
    expect(icon.tagName.toLowerCase()).toBe('svg')
    expect(container.querySelector('span.inline-flex.mr-1')).not.toBeNull()
  })

  it('renders an image when the icon is an http url', () => {
    const { container } = render(<DocumentTitleIcon icon="https://example.com/favicon.png" testId="document-title-icon" className="mr-1" />)

    const icon = screen.getByTestId('document-title-icon')
    expect(icon.tagName.toLowerCase()).toBe('img')
    expect(icon).toHaveAttribute('src', 'https://example.com/favicon.png')
    expect(container.querySelector('span.inline-flex.mr-1')).not.toBeNull()
  })

  it('renders nothing for an unrecognized icon value', () => {
    const { container } = render(<DocumentTitleIcon icon="definitely-not-a-real-icon" testId="document-title-icon" />)

    expect(screen.queryByTestId('document-title-icon')).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })
})
