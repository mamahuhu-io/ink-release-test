export interface ThemeFont {
  family: string
  src: string
  weight: number
  style: 'normal' | 'italic'
}
export interface ThemePackage {
  fonts: ThemeFont[]
  styles: Partial<Record<'editor' | 'light' | 'dark', string>>
}
export interface ThemePackageData {
  manifest: string
  assets: Record<string, string>
}

export function themeObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid theme object')
  return value as Record<string, unknown>
}

export function themeResourcePath(value: unknown, extensions: string[]): string {
  if (typeof value !== 'string' || value.length > 200) throw new Error('Invalid theme resource')
  const parts = value.split('/')
  if (parts.some(part => !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part))) throw new Error('Invalid theme resource path')
  const extension = value.split('.').at(-1)?.toLowerCase() ?? ''
  if (!extensions.includes(extension)) throw new Error('Invalid theme resource type')
  return value
}

function fontWeight(value: unknown): number {
  const weight = value ?? 400
  if (typeof weight !== 'number' || weight < 100 || weight > 900 || !Number.isInteger(weight)) throw new Error('Invalid font weight')
  return weight
}

function fontStyle(value: unknown): ThemeFont['style'] {
  const style = value ?? 'normal'
  if (style !== 'normal' && style !== 'italic') throw new Error('Invalid font style')
  return style
}

function parseFont(value: unknown): ThemeFont {
  const font = themeObject(value)
  if (Object.keys(font).some(key => !['family', 'src', 'weight', 'style'].includes(key))) throw new Error('Invalid font descriptor')
  if (typeof font.family !== 'string' || !/^[\p{L}\p{N} _-]{1,80}$/u.test(font.family)) throw new Error('Invalid font family')
  return { family: font.family, src: themeResourcePath(font.src, ['woff2', 'woff', 'ttf', 'otf']), weight: fontWeight(font.weight), style: fontStyle(font.style) }
}

function parseFonts(value: unknown): ThemeFont[] {
  if (!Array.isArray(value) || value.length > 32) throw new Error('Invalid fonts')
  const fonts = value.map(parseFont)
  const identities = fonts.map(font => `${font.family.toLowerCase()}:${font.weight}:${font.style}`)
  if (new Set(identities).size !== identities.length) throw new Error('Duplicate font face')
  return fonts
}

export function parseThemePackage(data: Record<string, unknown>): ThemePackage {
  const styles: ThemePackage['styles'] = {}
  for (const [key, path] of Object.entries(themeObject(data.styles ?? {}))) {
    if (key !== 'editor' && key !== 'light' && key !== 'dark') throw new Error('Invalid stylesheet mode')
    styles[key] = themeResourcePath(path, ['css'])
  }
  return { fonts: parseFonts(data.fonts), styles }
}
