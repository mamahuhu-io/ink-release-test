import { describe, expect, it } from 'vitest'
import { parseTheme } from './themeSchema'
import { compileThemeCss } from './themeCss'

const manifest = { schemaVersion: 2, id: 'vue-package', name: 'Vue', variants: { light: { colors: {} }, dark: { colors: {} } }, fonts: [{ family: 'Vue Sans', src: 'fonts/regular.woff2', weight: 400, style: 'normal' }], styles: { editor: 'editor.css' } }

describe('directory theme contract', () => {
  it('accepts package fonts without changing legacy documents', () => {
    expect(parseTheme(JSON.stringify(manifest)).package?.fonts[0].src).toBe('fonts/regular.woff2')
    expect(parseTheme(JSON.stringify({ schemaVersion: 1, id: 'old', name: 'Old', variants: { light: { colors: {} } } })).package).toBeUndefined()
  })
  it.each(['../secret.woff2', '/secret.woff2', 'fonts/../secret.woff2', 'https://host/font.woff2', 'fonts\\font.woff2'])('rejects external resource path %s', src => {
    expect(() => parseTheme(JSON.stringify({ ...manifest, fonts: [{ ...manifest.fonts[0], src }] }))).toThrow()
  })
  it('rejects undeclared font descriptors and unknown style entries', () => {
    expect(() => parseTheme(JSON.stringify({ ...manifest, styles: { app: 'app.css' } }))).toThrow()
    expect(() => parseTheme(JSON.stringify({ ...manifest, fonts: [{ ...manifest.fonts[0], weight: 9999 }] }))).toThrow()
  })
})

describe('editor stylesheet boundary', () => {
  it('compiles public selectors and isolates rules from print', () => {
    const css = compileThemeCss('.ink-content .ink-heading[data-level="2"] { border-bottom: 1px solid #ddd; }', 'editor.css', 'vue-package')
    expect(css).toContain('@media screen')
    expect(css).toContain('data-ink-theme="vue-package"')
    expect(css).toContain('h2')
    expect(css).toContain('border-bottom: 1px solid #ddd')
  })
  it.each([
    'body { color: red }',
    '.ink-content { position: fixed }',
    '.ink-content { color: red !important }',
    '.ink-content { background-image: url(https://host/x) }',
    '.ink-content { --vue-image: url(https://host/x) }',
    '@import "remote.css";',
    '@font-face { font-family: X; src: url(x) }',
    '.ink-content button { color: red }',
    '.ink-content:has(input[value="secret"]) { color: red }',
    '.ink-content { color: var(--private-app-color) }',
    '.ink-content { color: red; & body { color: blue } }',
  ])('rejects unsupported CSS: %s', css => {
    expect(() => compileThemeCss(css, 'editor.css', 'vue-package')).toThrow(/editor.css/)
  })
  it('reports the failing source line', () => {
    expect(() => compileThemeCss('\n.ink-content { display: none; }', 'editor.css', 'vue-package')).toThrow(/:2:/)
  })
})
