import { loadLocale } from '../lib/i18n'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BulkActionBar } from './BulkActionBar'

describe('BulkActionBar', () => {
  it('shows the count and accessible deletion/clear controls', () => {
    const onDelete = vi.fn()
    const onClear = vi.fn()
    render(<BulkActionBar count={5} onDelete={onDelete} onClear={onClear} />)
    expect(screen.getByText('5 selected')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    const remove = screen.getByRole('button', { name: 'Permanently delete selected files' })
    expect(remove).toHaveAttribute('data-variant', 'destructive')
    remove.focus()
    expect(remove).toHaveFocus()
    fireEvent.click(remove)
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(onDelete).toHaveBeenCalledOnce()
    expect(onClear).toHaveBeenCalledOnce()
  })

  it('localizes the count and actions without changing activation', async () => {
    await loadLocale('zh-CN')
    const onDelete = vi.fn()
    render(<BulkActionBar locale="zh-CN" count={2} onDelete={onDelete} onClear={vi.fn()} />)
    expect(screen.getByText('已选择 2 项')).toBeInTheDocument()
    const remove = screen.getByRole('button', { name: '永久删除所选文件' })
    expect(remove).toHaveAttribute('title', '永久删除所选文件')
    fireEvent.click(remove)
    expect(onDelete).toHaveBeenCalledOnce()
  })
})
