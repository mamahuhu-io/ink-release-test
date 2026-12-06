import { describe, expect, it } from 'vitest'
import { parseTheme, themeVariables } from './themeSchema'

const theme = { schemaVersion: 1, id: 'paper', name: 'Paper', variants: { light: { colors: { 'surface-editor': '#faf8f3' } } }, editor: { fontSize: 18, lineHeight: 1.8 } }

describe('Ink theme import contract', () => {
  it('accepts partial themes and converts typography to CSS variables', () => {
    const parsed = parseTheme(JSON.stringify(theme))
    expect(themeVariables(parsed, 'light')).toMatchObject({ '--surface-editor': '#faf8f3', '--editor-font-size': '18px', '--editor-line-height': '1.8' })
    expect(themeVariables(parsed, 'dark')['--surface-editor']).toBeUndefined()
  })
  it.each([
    { ...theme, schemaVersion: 2 },
    { ...theme, id: '../escape' },
    { ...theme, id: 'default' },
    { ...theme, editor: { fontSize: -2 } },
    { ...theme, editor: { fontSize: '18px' } },
    { ...theme, editor: { fontFamily: 'url(https://example.com)' } },
    { ...theme, variants: { light: { colors: { 'surface-editor': 'red; display:none' } } } },
    { ...theme, variants: { light: { colors: { unsupported: '#ffffff' } } } },
    { ...theme, css: 'body { display: none }' },
  ])('rejects invalid or unsupported theme data: %j', (value) => {
    expect(() => parseTheme(JSON.stringify(value))).toThrow()
  })
  it('rejects oversized input and prototype property names', () => {
    expect(() => parseTheme(' '.repeat(131073))).toThrow()
    expect(() => parseTheme(JSON.stringify(theme).replace('"fontSize":18', '"__proto__":{}'))).toThrow()
  })
  it('supports heading, list, quote and table typography', () => {
    const parsed = parseTheme(JSON.stringify({ ...theme, headings: { h1: { fontSize: 36 } }, blockquote: { paddingLeft: 20 }, table: { fontSize: 16 }, lists: { itemSpacing: 6 } }))
    expect(themeVariables(parsed, 'light')).toMatchObject({ '--headings-h1-font-size': '36px', '--blockquote-padding-left': '20px', '--table-font-size': '16px', '--lists-item-spacing': '6px' })
  })
})
