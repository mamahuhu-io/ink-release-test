import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import { QuickOpenPalette } from './QuickOpenPalette'
import { InlineWikilinkSuggestionList } from './InlineWikilinkParts'
import { makeEntry } from '../test-utils/documentListTestUtils'

describe('Document creation and reference presentation', () => {
  it.each([
    ['en', 'Create document "Research"'],
    ['zh-CN', '创建文档“Research”'],
  ] as const)('uses localized creation copy in %s', async (locale, create) => {
    await loadLocale(locale)
    const onCreateDocument = vi.fn()
    render(<QuickOpenPalette open entries={[]} locale={locale} onSelect={vi.fn()} onClose={vi.fn()} onCreateDocument={onCreateDocument} />)
    fireEvent.change(screen.getByPlaceholderText(locale === 'en' ? 'Search files' : '搜索文件'), { target: { value: 'Research' } })
    fireEvent.click(screen.getByRole('button', { name: create }))
    expect(onCreateDocument).toHaveBeenCalledWith('Research')

  })

  it.each([null, 'Note', 'Custom Type'])('preserves actual metadata without inventing a type for %s', isA => {
    const entry = makeEntry({ title: 'Target document', isA })
    render(<InlineWikilinkSuggestionList suggestions={[{ entry, title: entry.title, target: 'Target document' }]} selectedIndex={0} onHover={vi.fn()} onSelect={vi.fn()} typeEntryMap={{}} />)
    expect(screen.getByRole('button')).toHaveTextContent('Target document')
    if (isA) expect(screen.getByText(isA, { exact: true })).toBeInTheDocument()
    else expect(screen.queryByText('Note', { exact: true })).not.toBeInTheDocument()
    expect(entry.isA).toBe(isA)
  })
})
