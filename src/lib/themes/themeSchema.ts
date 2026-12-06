import contract from './themeContract.json'
import defaults from '../../theme.json'
import colorTokens from './colorTokens.json'
import type { ResolvedThemeMode } from '../themeMode'
import { parseThemePackage, type ThemePackage } from './themePackageSchema'

export const MAX_THEME_BYTES = 131072
export const DEFAULT_THEME_ID = 'default'
export const BUILTIN_THEME_IDS = ['default', 'ink-paper', 'ink-midnight']
export type ThemeRecord = Record<string, unknown>
export interface InkTheme {
  schemaVersion: 1 | 2
  contractVersion?: 1
  modeTypography?: Partial<Record<ResolvedThemeMode, Record<string, string>>>
  id: string
  name: string
  variants: Partial<Record<ResolvedThemeMode, { colors: Record<string, string> }>>
  typography: Record<string, string>
  source: 'builtin' | 'custom'
  package?: ThemePackage
}

const COLORS = new Set(colorTokens)
const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const FONT_FAMILY_PATTERN = /^[\p{L}\p{N}\s,'"_-]+$/u
const SECTIONS = ['editor', 'headings', 'lists', 'checkboxes', 'inlineStyles', 'blockquote', 'table', 'horizontalRule']

function fail(path: string): never {
  throw new Error(`Invalid theme: ${path}`)
}

function record(value: unknown, path: string): ThemeRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(path)
  return value as ThemeRecord
}

export function validThemeId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value)
}

function cssKey(path: string): string {
  return `--${path.replaceAll('.', '-').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`
}

function numberRange(path: string): [number, number] {
  if (path.endsWith('fontSize')) return [8, 96]
  if (path.endsWith('fontWeight')) return [100, 900]
  if (path.endsWith('lineHeight')) return [1, 3]
  if (path.endsWith('maxWidth')) return [320, 2400]
  if (path.endsWith('letterSpacing')) return [-4, 12]
  return [0, 160]
}

function numericValue(value: unknown, path: string): string {
  const [min, max] = numberRange(path)
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return fail(path)
  const unitless = path.endsWith('fontWeight') || path.endsWith('lineHeight')
  return `${value}${unitless ? '' : 'px'}`
}

function stringValue(value: unknown, fallback: string, path: string): string {
  if (typeof value !== 'string' || value.length > 200) return fail(path)
  if (path.endsWith('fontFamily') && FONT_FAMILY_PATTERN.test(value) && value.trim()) return value
  if (HEX_COLOR.test(value) && fallback.startsWith('var(')) return value
  if (value === fallback) return value
  return fail(path)
}

function typographyVariables(value: unknown, reference: ThemeRecord, path: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, item] of Object.entries(record(value, path))) {
    if (!Object.hasOwn(reference, key)) fail(`${path}.${key}`)
    const fallback = reference[key]
    const nextPath = `${path}.${key}`
    if (typeof fallback === 'number') result[cssKey(nextPath)] = numericValue(item, nextPath)
    else if (typeof fallback === 'string') result[cssKey(nextPath)] = stringValue(item, fallback, nextPath)
    else Object.assign(result, typographyVariables(item, record(fallback, nextPath), nextPath))
  }
  return result
}

function readColors(value: unknown): Record<string, string> {
  const colors = record(value, 'colors')
  const result: Record<string, string> = {}
  for (const [key, color] of Object.entries(colors)) {
    if (!COLORS.has(key) || typeof color !== 'string' || !HEX_COLOR.test(color)) fail(`colors.${key}`)
    result[key] = color
  }
  return result
}

function readVariants(value: unknown, extended: boolean): InkTheme['variants'] {
  const variants = record(value, 'variants')
  const result: InkTheme['variants'] = {}
  if (Object.keys(variants).length === 0) fail('variants')
  for (const [mode, value] of Object.entries(variants)) {
    if (mode !== 'light' && mode !== 'dark') fail(`variants.${mode}`)
    const variant = record(value, mode)
    if (Object.keys(variant).some(key => key !== 'colors' && !(extended && key === 'typography'))) fail(mode)
    result[mode] = { colors: readColors(variant.colors) }
  }
  return result
}

function readTypography(value: ThemeRecord): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (!contract.typographySections.includes(key)) fail(`typography.${key}`)
    const reference = key === 'sourceEditor' ? { fontFamily: defaults.inlineStyles.code.fontFamily, fontSize: 15, lineHeight: 1.6 } : record(Reflect.get(defaults, key), key)
    Object.assign(result, typographyVariables(item, reference, key))
  }
  return result
}

function readModeTypography(value: unknown): InkTheme['modeTypography'] {
  return Object.fromEntries(Object.entries(record(value, 'variants')).map(([mode, variant]) => {
    const data = record(variant, mode)
    return [mode, readTypography(record(data.typography ?? {}, `${mode}.typography`))]
  }))
}

export function parseTheme(text: string, source: InkTheme['source'] = 'custom'): InkTheme {
  if (new TextEncoder().encode(text).length > MAX_THEME_BYTES) fail('size')
  const data = record(JSON.parse(text), 'root')
  if (data.schemaVersion !== 1 && data.schemaVersion !== 2) fail('schemaVersion')
  if (!validThemeId(data.id) || (source === 'custom' && BUILTIN_THEME_IDS.includes(data.id))) fail('id')
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 80) fail('name')
  const extended = data.contractVersion === contract.version
  if (data.contractVersion !== undefined && (!extended || data.schemaVersion !== 2)) fail('contractVersion')
  const allowed = new Set(['schemaVersion', 'id', 'name', 'variants', ...SECTIONS, ...(data.schemaVersion === 2 ? ['fonts', 'styles', 'sourceEditor', 'contractVersion'] : [])])
  const typography: Record<string, string> = {}
  for (const [key, value] of Object.entries(data)) {
    if (!allowed.has(key)) fail(key)
    if (SECTIONS.includes(key)) Object.assign(typography, typographyVariables(value, record(Reflect.get(defaults, key), key), key))
    if (key === 'sourceEditor') Object.assign(typography, typographyVariables(value, { fontFamily: defaults.inlineStyles.code.fontFamily, fontSize: 15, lineHeight: 1.6 }, key))
  }
  const themePackage = data.schemaVersion === 2 ? { package: parseThemePackage(data) } : {}
  return { schemaVersion: data.schemaVersion, id: data.id, name: data.name.trim(), variants: readVariants(data.variants, extended), typography, source, ...themePackage, ...(extended ? { contractVersion: 1, modeTypography: readModeTypography(data.variants) } : {}) }
}

export function themeVariables(theme: InkTheme, mode: ResolvedThemeMode): Record<string, string> {
  const variant = mode === 'dark' ? theme.variants.dark : theme.variants.light
  const typography = mode === 'dark' ? theme.modeTypography?.dark : theme.modeTypography?.light
  const colors = Object.entries(variant?.colors ?? {}).map(([key, value]) => [`--${key}`, value])
  return { ...Object.fromEntries(colors), ...theme.typography, ...typography }
}
