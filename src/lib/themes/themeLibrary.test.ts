import { describe, expect, it } from 'vitest'
import { resolveThemeLibrary } from './themeLibrary'

const good = JSON.stringify({ schemaVersion: 1, id: 'custom', name: 'Custom', variants: { light: { colors: {} } } })

describe('theme library recovery', () => {
  it('preserves valid installed themes and falls back when selected theme disappears', () => {
    const result = resolveThemeLibrary({ selected: 'missing', documents: [good, '{broken'], rejected: 1 })
    expect(result.selected.id).toBe('default')
    expect(result.themes.map(theme => theme.id)).toContain('custom')
    expect(result.rejected).toBe(3)
  })
  it('loads a custom selection without replacing built-ins', () => {
    const result = resolveThemeLibrary({ selected: 'custom', documents: [good], rejected: 0 })
    expect(result.selected.id).toBe('custom')
    expect(result.themes).toHaveLength(4)
  })
  it('ignores duplicate ids and builtin replacement attempts', () => {
    const result = resolveThemeLibrary({ selected: 'default', documents: [good, good, good.replace('custom', 'default')], rejected: 0 })
    expect(result.themes).toHaveLength(4)
    expect(result.rejected).toBe(2)
  })
})
