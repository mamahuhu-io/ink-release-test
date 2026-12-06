import { describe, expect, it } from 'vitest'
import { parseTheme, themeVariables } from './themeSchema'
import { compileThemeCss } from './themeCss'

const base = { schemaVersion: 2, contractVersion: 1, id: 'adapted', name: 'Adapted', fonts: [], variants: { light: { colors: {} } } }

describe('versioned theme adaptation', () => {
  it('merges mode typography over common values without leaking into the other mode', () => {
    const theme = parseTheme(JSON.stringify({ ...base, editor: { paragraphSpacing: 8 }, variants: {
      light: { colors: {}, typography: { editor: { paragraphSpacing: 12 }, lists: { bulletColor: '#123456' } } },
      dark: { colors: {}, typography: { editor: { paragraphSpacing: 18 }, sourceEditor: { fontSize: 17 } } },
    } }))
    expect(themeVariables(theme, 'light')['--editor-paragraph-spacing']).toBe('12px')
    expect(themeVariables(theme, 'dark')['--editor-paragraph-spacing']).toBe('18px')
    expect(themeVariables(theme, 'dark')['--lists-bullet-color']).toBeUndefined()
    expect(themeVariables(theme, 'dark')['--source-editor-font-size']).toBe('17px')
  })
  it('requires the capability version and validates each mode using the same bounds', () => {
    for (const value of [
      { ...base, contractVersion: 100 },
      { ...base, contractVersion: undefined, variants: { light: { colors: {}, typography: {} } } },
      { ...base, variants: { light: { colors: {}, typography: { editor: { fontSize: 1000 } } } } },
      { ...base, variants: { light: { colors: {}, typography: { unknown: {} } } } },
    ]) expect(() => parseTheme(JSON.stringify(value))).toThrow()
  })
  it('compiles type-specific callouts without global feedback colors or arbitrary attributes', () => {
    const css = compileThemeCss('.ink-content .ink-callout[data-type="important"] .ink-callout-title { color: #123456; }', 'light.css', 'adapted')
    expect(css).toContain('[data-callout-type="important"]')
    expect(css).toContain('.ink-callout__header')
    expect(css).not.toContain('feedback-')
    expect(() => compileThemeCss('.ink-content .ink-callout[data-type="anything"] { color: red; }', 'x.css', 'adapted')).toThrow()
  })
  it('uses local default-highlight variables to preserve explicit user colors', () => {
    const css = compileThemeCss('.ink-content .ink-highlight { background-color: #ffff00; color: #222222; }', 'light.css', 'adapted')
    expect(css).toContain('--theme-highlight-background: #ffff00')
    expect(css).toContain('--theme-highlight-text: #222222')
  })
  it('supports checked boxes, list marker roles and bounded text wrapping', () => {
    const css = compileThemeCss('.ink-content .ink-task-box:checked { accent-color: #123456; }\n.ink-content .ink-numbered-list { color: #123456; }\n.ink-content .ink-paragraph { overflow-wrap: anywhere; }', 'light.css', 'adapted')
    expect(css).toContain('input[type="checkbox"]:checked')
    expect(css).toContain('--theme-list-marker-color: #123456')
    expect(() => compileThemeCss('.ink-content .ink-paragraph:checked { color: red; }', 'x.css', 'adapted')).toThrow()
  })
})
