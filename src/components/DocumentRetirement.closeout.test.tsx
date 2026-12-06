import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import { BulkActionBar } from './BulkActionBar'
import { ListView } from './document-list/DocumentListViews'
import { buildNavigationCommands } from '../hooks/commands/navigationCommands'

describe('current document surface', () => {
  it('offers bulk deletion and clearing without retired state controls', () => {
    const onDelete = vi.fn()
    const onClear = vi.fn()
    render(<BulkActionBar count={2} onDelete={onDelete} onClear={onClear} />)
    expect(screen.getAllByRole('button')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Permanently delete selected files' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(onDelete).toHaveBeenCalledOnce()
    expect(onClear).toHaveBeenCalledOnce()
  })

  it.each([
    ['en', 'No documents found'],
    ['zh-CN', '未找到文档'],
  ] as const)('uses document wording in the %s empty list', async (locale, message) => {
    await loadLocale(locale)
    render(<ListView searched={[]} query="" renderItem={() => null} locale={locale} />)
    expect(screen.getByText(message)).toBeInTheDocument()
  })

  it('constructs current navigation without Inbox or document archive commands', () => {
    const onSelect = vi.fn()
    const commands = buildNavigationCommands({ onQuickOpen: vi.fn(), onSelect })
    expect(commands.map(command => command.id)).not.toContain('go-inbox')
    expect(commands.map(command => command.id)).not.toContain('go-archived')
    commands.find(command => command.id === 'go-changes')?.execute()
    expect(onSelect).toHaveBeenCalledWith({ kind: 'filter', filter: 'changes' })
  })
})
