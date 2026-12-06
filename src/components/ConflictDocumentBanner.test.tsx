import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ConflictDocumentBanner } from './ConflictDocumentBanner'

describe('ConflictNoteBanner', () => {
  it.each([
    { locale: 'en' as const, message: 'This document has a merge conflict' },
    { locale: 'zh-CN' as const, message: '此文档存在合并冲突' },
  ])('renders the document conflict message in $locale', ({ locale, message }) => {
    render(<ConflictDocumentBanner locale={locale} onKeepMine={vi.fn()} onKeepTheirs={vi.fn()} />)
    expect(screen.getByText(message)).toBeInTheDocument()
  })

  it('calls onKeepMine when clicking Keep mine button', () => {
    const onKeepMine = vi.fn()
    render(<ConflictDocumentBanner onKeepMine={onKeepMine} onKeepTheirs={vi.fn()} />)
    fireEvent.click(screen.getByTestId('conflict-keep-mine-btn'))
    expect(onKeepMine).toHaveBeenCalledOnce()
  })

  it('calls onKeepTheirs when clicking Keep theirs button', () => {
    const onKeepTheirs = vi.fn()
    render(<ConflictDocumentBanner onKeepMine={vi.fn()} onKeepTheirs={onKeepTheirs} />)
    fireEvent.click(screen.getByTestId('conflict-keep-theirs-btn'))
    expect(onKeepTheirs).toHaveBeenCalledOnce()
  })

  it('has the correct test id', () => {
    render(<ConflictDocumentBanner onKeepMine={vi.fn()} onKeepTheirs={vi.fn()} />)
    expect(screen.getByTestId('conflict-document-banner')).toBeInTheDocument()
  })
})
