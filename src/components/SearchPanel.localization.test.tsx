import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadLocale } from '../lib/i18n'
import { SearchPanel } from './SearchPanel'

describe('Document search localization', () => {
  it.each([
    ['en', 'Search document contents'],
    ['zh-CN', '搜索文档内容'],
  ] as const)('localizes the document search idle hint in %s', async (locale, label) => {
    await loadLocale(locale)
    render(<SearchPanel open documentRootPath="/vault" entries={[]} locale={locale} onSelectDocument={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
