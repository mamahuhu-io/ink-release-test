import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DeleteProgressNotice } from './DeleteProgressNotice'

describe('DeleteProgressNotice', () => {
  it('renders nothing when no delete is in progress', () => {
    render(<DeleteProgressNotice count={0} />)
    expect(screen.queryByTestId('delete-progress-notice')).not.toBeInTheDocument()
  })

  it('renders the singular progress message', () => {
    render(<DeleteProgressNotice count={1} />)
    expect(screen.getByTestId('delete-progress-notice')).toHaveTextContent('Deleting document…')
  })

  it('renders the plural progress message', () => {
    render(<DeleteProgressNotice count={3} />)
    expect(screen.getByTestId('delete-progress-notice')).toHaveTextContent('Deleting 3 documents…')
  })
})


it.each([
  { count: 1, message: '正在删除文档…' },
  { count: 3, message: '正在删除 3 个文档…' },
])('renders the shared progress message in Chinese for $count documents', ({ count, message }) => {
  render(<DeleteProgressNotice count={count} locale="zh-CN" />)
  expect(screen.getByTestId('delete-progress-notice')).toHaveTextContent(message)
})
