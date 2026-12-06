import type { InkTheme } from './themeSchema'
import type { ThemePackageData } from './themePackageSchema'

export function themeAssetBytes(data: ThemePackageData, path: string, limit: number): Uint8Array<ArrayBuffer> {
  const text = data.assets[path]
  if (typeof text !== 'string' || text.length > Math.ceil(limit / 3) * 4) throw new Error(`${path}: resource missing or too large`)
  const bytes = Uint8Array.from(atob(text), char => char.charCodeAt(0))
  if (bytes.length > limit) throw new Error(`${path}: resource too large`)
  return bytes
}

export function fontFamilyMap(theme: InkTheme): Map<string, string> {
  return new Map((theme.package?.fonts ?? []).map((font, index) => [font.family.toLowerCase(), `InkTheme_${theme.id}_${index}`]))
}

export function mapFontFamily(value: string, families: Map<string, string>): string {
  return value.split(',').map(item => {
    const name = item.trim().replace(/^['"]|['"]$/g, '')
    const replacement = families.get(name.toLowerCase())
    return replacement ? `"${replacement}"` : item.trim()
  }).join(', ')
}

function validFontSignature(bytes: Uint8Array): boolean {
  const signature = Array.from(bytes.subarray(0, 4)).join(',')
  return ['119,79,70,50', '119,79,70,70', '79,84,84,79', '0,1,0,0'].includes(signature)
}

export async function loadPackageFonts(theme: InkTheme, data: ThemePackageData): Promise<FontFace[]> {
  const families = fontFamilyMap(theme)
  const faces: FontFace[] = []
  for (const font of theme.package?.fonts ?? []) {
    const bytes = themeAssetBytes(data, font.src, 30 * 1024 * 1024)
    if (!validFontSignature(bytes)) throw new Error(`${font.src}: invalid font file`)
    const face = new FontFace(families.get(font.family.toLowerCase()) ?? font.family, bytes.buffer, { weight: String(font.weight), style: font.style, display: 'swap' })
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([face.load(), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Font loading timed out')), 10000) })])
    } catch { throw new Error(`${font.src}: font could not be loaded`) }
    finally { clearTimeout(timeout) }
    faces.push(face)
  }
  return faces
}
