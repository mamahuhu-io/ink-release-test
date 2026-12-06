import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentStatisticsButton } from './DocumentStatistics'
import { documentStatistics, selectionStatistics } from '../../utils/documentStatistics'

vi.mock('../../lib/telemetry', () => ({ trackEvent: vi.fn() }))

describe('document statistics button', () => {
  beforeEach(() => localStorage.clear())

  it('opens all statistics and remembers a chosen unit after remount', () => {
    const stats = documentStatistics('Hello world\n你好')
    const view = render(<DocumentStatisticsButton total={stats} selected={null} />)
    fireEvent.click(screen.getByRole('button', { name: /4 words/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Whole document')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: /Source lines/ }))
    expect(screen.getByTestId('document-statistics-trigger')).toHaveTextContent('2 lines')
    view.unmount()
    render(<DocumentStatisticsButton total={stats} selected={null} />)
    expect(screen.getByTestId('document-statistics-trigger')).toHaveTextContent('2 lines')
  })

  it('shows selected and whole-document counts together with localized labels', () => {
    render(<DocumentStatisticsButton total={documentStatistics('你好 hello world')} selected={selectionStatistics('你好')} locale="zh-CN" />)
    fireEvent.click(screen.getByRole('button', { name: /选中/ }))
    expect(screen.getByTestId('document-statistics-trigger')).toHaveTextContent('选中 2 字')
    expect(screen.getByText('全文')).toBeInTheDocument()
    expect(screen.getByText('选区')).toBeInTheDocument()
  })

  it('falls back to words for an invalid stored unit', () => {
    localStorage.setItem('ink:document-statistics-unit', 'invalid')
    render(<DocumentStatisticsButton total={documentStatistics('')} selected={null} />)
    expect(screen.getByTestId('document-statistics-trigger')).toHaveTextContent('0 words')
  })
})
