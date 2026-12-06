import postcss from 'postcss'
import { RUNTIME_STYLE_NONCE } from '../runtimeStyleNonce'
import { compileThemeCss } from './themeCss'
import { fontFamilyMap, loadPackageFonts, mapFontFamily, themeAssetBytes } from './themePackageFonts'
import type { ThemePackageData } from './themePackageSchema'
import { loadThemePackage } from './themePackageStorage'
import { parseTheme, type InkTheme } from './themeSchema'

export interface PreparedTheme {
  theme: InkTheme
  css: Record<'light' | 'dark', string>
  fonts: FontFace[]
}
let current: PreparedTheme | null = null
let stylesheet: HTMLStyleElement | null = null

function packageCss(theme: InkTheme, data: ThemePackageData, file: string | undefined): string {
  if (!file) return ''
  const text = new TextDecoder('utf-8', { fatal: true }).decode(themeAssetBytes(data, file, 131072))
  const root = postcss.parse(compileThemeCss(text, file, theme.id))
  root.walkDecls('font-family', declaration => { declaration.value = mapFontFamily(declaration.value, fontFamilyMap(theme)) })
  return root.toString()
}

function preparedTypography(theme: InkTheme, typography = theme.typography): Record<string, string> {
  const families = fontFamilyMap(theme)
  return Object.fromEntries(Object.entries(typography).map(([key, value]) => [key, key.endsWith('font-family') ? mapFontFamily(value, families) : value]))
}

export async function prepareTheme(theme: InkTheme, supplied?: ThemePackageData): Promise<PreparedTheme> {
  if (!theme.package) return { theme, css: { light: '', dark: '' }, fonts: [] }
  const data = supplied ?? await loadThemePackage(theme.id)
  const actual = parseTheme(data.manifest)
  if (JSON.stringify(actual) !== JSON.stringify(theme)) throw new Error('Theme package changed; reload themes')
  const paths = new Set([...Object.values(theme.package.styles), ...theme.package.fonts.map(font => font.src)])
  if (Object.keys(data.assets).some(key => !paths.has(key))) throw new Error('Undeclared theme resource')
  const encodedSize = Object.values(data.assets).reduce((sum, value) => sum + value.length, 0)
  if (encodedSize > Math.ceil(100 * 1024 * 1024 / 3) * 4) throw new Error('Theme package too large')
  const common = packageCss(theme, data, theme.package.styles.editor)
  const css = { light: common + packageCss(theme, data, theme.package.styles.light), dark: common + packageCss(theme, data, theme.package.styles.dark) }
  const fonts = await loadPackageFonts(theme, data)
  return { theme: { ...theme, typography: preparedTypography(theme), ...(theme.modeTypography ? { modeTypography: Object.fromEntries(Object.entries(theme.modeTypography).map(([mode, values]) => [mode, preparedTypography(theme, values)])) } : {}) }, css, fonts }
}

export function activatePreparedTheme(prepared: PreparedTheme): void {
  for (const face of current?.fonts ?? []) document.fonts.delete(face)
  for (const face of prepared.fonts) document.fonts.add(face)
  current = prepared
}

export function applyPackageMode(mode: 'light' | 'dark'): void {
  if (!current?.css[mode]) { stylesheet?.remove(); stylesheet = null; return }
  if (!stylesheet) {
    stylesheet = document.createElement('style')
    stylesheet.id = 'ink-theme-editor-styles'
    stylesheet.nonce = RUNTIME_STYLE_NONCE
    document.head.appendChild(stylesheet)
  }
  stylesheet.textContent = current.css[mode]
}
