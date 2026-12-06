import contract from './themeContract.json'
import colorTokens from './colorTokens.json'
import { validateCssBounds } from './themeCssBounds'

const PROPERTIES = new Set(contract.properties)
const VARIABLES = new Set(colorTokens.map(token => `--${token}`))
const SAFE_TEXT = /^[\p{L}\p{N}\s#.,%()'"_-]+$/u

export function validateThemeDeclaration(property: string, value: string): void {
  const custom = /^--theme-[a-z][a-z0-9-]*$/.test(property)
  if (!custom && !PROPERTIES.has(property)) throw new Error(`Unsupported property: ${property}`)
  if (custom && !/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) throw new Error('Theme variables must be hexadecimal colors')
  if (value.length > 300 || !SAFE_TEXT.test(value)) throw new Error('Unsupported CSS value')
  if (/\b(?:url|image|image-set|attr|env|expression)\s*\(/i.test(value)) throw new Error('External or dynamic CSS value')
  for (const match of value.matchAll(/([a-zA-Z-]+)\s*\(/g)) {
    if (!['var', 'rgb', 'rgba', 'hsl', 'hsla'].includes(match[1])) throw new Error('Unsupported CSS function')
  }
  for (const match of value.matchAll(/--[a-zA-Z0-9-]+/g)) {
    if (!VARIABLES.has(match[0]) && !/^--theme-[a-z][a-z0-9-]*$/.test(match[0])) throw new Error('Private CSS variable')
  }
  if (/\b(?:inherit|initial|unset|revert|revert-layer)\b/.test(value)) throw new Error('Unsupported CSS reset')
  if (property === 'color' && /transparent|#(?:[\da-f]{3}|[\da-f]{6})00\b/i.test(value)) throw new Error('Invisible text')
  if (property === 'font-size' && /^0(?:\D|$)/.test(value.trim())) throw new Error('Invisible text size')
  if (/^-/.test(value.trim()) && /^(?:margin|padding|max-width)/.test(property)) throw new Error('Negative layout value')
  validateCssBounds(property, value)
  if (!custom && !value.includes('var(')) {
    const style = document.createElement('span').style
    style.setProperty(property, value)
    if (!style.getPropertyValue(property)) throw new Error('Invalid CSS property value')
  }
}
