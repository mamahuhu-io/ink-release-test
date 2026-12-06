import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import { makeEntry } from '../test-utils/documentListTestUtils'
import { CommandPaletteAiMode } from './CommandPaletteAiMode'
import { InlineWikilinkInput } from './InlineWikilinkInput'

describe('Inline reference presentation', () => {
  it.each([
    ['en', 'Type [[ to insert a document reference inline.'],
    ['zh-CN', '输入 [[ 在文本中插入文档引用。'],
  ] as const)('shows the actual AI reference hint in %s', async (locale, hint) => {
    await loadLocale(locale)
    render(<CommandPaletteAiMode entries={[]} value=" prompt" locale={locale} claudeCodeReady onChange={vi.fn()} onSubmit={vi.fn()} />)
    expect(screen.getByText(hint)).toBeVisible()
  })

  it.each(['floating', 'palette'] as const)('preserves selection and empty behavior in %s mode', variant => {
    const onChange = vi.fn()
    const entry = makeEntry({ title: 'Target document', isA: null, filename: 'Target document.md', path: '/docs/Target document.md' })
    const props = { entries: [entry], onChange, suggestionListVariant: variant, paletteEmptyState: <span>Reference hint</span> }
    const view = render(<InlineWikilinkInput {...props} value="" />)
    expect(screen.queryByText('Reference hint') !== null).toBe(variant === 'palette')
    expect(screen.queryByTestId('wikilink-menu')).not.toBeInTheDocument()
    view.rerender(<InlineWikilinkInput key="query" {...props} value="[[Target" />)
    expect(screen.queryByText('Reference hint')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Target document' }))
    expect(onChange).toHaveBeenCalledWith('[[Target document]]')
    view.rerender(<InlineWikilinkInput key="plain" {...props} value="plain text" />)
    expect(screen.queryByTestId('wikilink-menu')).not.toBeInTheDocument()
    expect(screen.queryByText('Reference hint') !== null).toBe(variant === 'palette')
  })
})
