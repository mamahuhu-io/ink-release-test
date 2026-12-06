import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareTheme, activatePreparedTheme, applyPackageMode } from './themePackageRuntime'
import { parseTheme } from './themeSchema'
import { themeAssetBytes, fontFamilyMap, mapFontFamily } from './themePackageFonts'
import type { ThemePackageData } from './themePackageSchema'

const manifest = JSON.stringify({ schemaVersion: 2, id: 'font-test', name: 'Font test', variants: { light: { colors: {} }, dark: { colors: {} } }, fonts: [{ family: 'Local Sans', src: 'fonts/main.woff2', weight: 400 }], styles: { editor: 'editor.css', dark: 'dark.css' }, editor: { fontFamily: "'Local Sans', sans-serif" } })
function fixture(): ThemePackageData {
  return { manifest, assets: { 'fonts/main.woff2': btoa('wOF2test'), 'editor.css': btoa('.ink-content { color: #123456; }'), 'dark.css': btoa('.ink-content { color: #eeeeee; }') } }
}

const loaded = new Set<FontFace>()
class FakeFontFace {
  constructor(public family: string) {}
  async load() { return this }
}
beforeEach(() => {
  loaded.clear()
  vi.stubGlobal('FontFace', FakeFontFace)
  Object.defineProperty(document, 'fonts', { configurable: true, value: loaded })
})
afterEach(() => { vi.unstubAllGlobals(); document.getElementById('ink-theme-editor-styles')?.remove() })

describe('prepared theme resources', () => {
  it('loads faces before activation and removes old faces on reset', async () => {
    const prepared = await prepareTheme(parseTheme(manifest), fixture())
    expect(loaded.size).toBe(0)
    expect(prepared.theme.typography['--editor-font-family']).toContain('InkTheme_font-test_0')
    activatePreparedTheme(prepared)
    applyPackageMode('dark')
    expect(loaded.size).toBe(1)
    expect(document.getElementById('ink-theme-editor-styles')?.textContent).toContain('#eeeeee')
    activatePreparedTheme({ theme: prepared.theme, fonts: [], css: { light: '', dark: '' } })
    applyPackageMode('light')
    expect(loaded.size).toBe(0)
    expect(document.getElementById('ink-theme-editor-styles')).toBeNull()
  })
  it('rejects corrupt fonts without registering a face', async () => {
    const data = fixture()
    data.assets['fonts/main.woff2'] = btoa('bad font')
    await expect(prepareTheme(parseTheme(manifest), data)).rejects.toThrow('invalid font file')
    expect(loaded.size).toBe(0)
  })
  it('rejects CSS in either appearance before applying any resources', async () => {
    const data = fixture()
    data.assets['dark.css'] = btoa('.ink-content { display: none; }')
    await expect(prepareTheme(parseTheme(manifest), data)).rejects.toThrow('dark.css')
    expect(loaded.size).toBe(0)
  })
  it('rejects missing, undeclared and changed resources', async () => {
    const data = fixture()
    delete data.assets['editor.css']
    await expect(prepareTheme(parseTheme(manifest), data)).rejects.toThrow('editor.css')
    data.assets['extra.css'] = ''
    await expect(prepareTheme(parseTheme(manifest), data)).rejects.toThrow('Undeclared')
    await expect(prepareTheme(parseTheme(manifest), { ...fixture(), manifest: manifest.replace('Font test', 'Changed') })).rejects.toThrow('changed')
  })
  it('bounds resource reads and preserves fallback fonts', () => {
    expect(() => themeAssetBytes(fixture(), 'fonts/main.woff2', 2)).toThrow('too large')
    const families = fontFamilyMap(parseTheme(manifest))
    expect(mapFontFamily("'Local Sans', monospace", families)).toBe('"InkTheme_font-test_0", monospace')
  })
})
