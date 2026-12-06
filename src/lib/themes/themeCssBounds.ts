function lengthValues(value: string, max: number, allowNegative = false): void {
  const lengths = value.replace(/#[\da-f]+|(?:rgba?|hsla?|var)\([^)]*\)/gi, '')
  for (const match of lengths.matchAll(/(-?\d*\.?\d+)([a-z%]*)/gi)) {
    const number = Number(match[1])
    const unit = match[2].toLowerCase()
    if (!['', 'px', 'em', 'rem', '%'].includes(unit)) throw new Error('Unsupported CSS unit')
    const magnitude = ['em', 'rem'].includes(unit) ? number * 16 : number
    if ((!allowNegative && number < 0) || Math.abs(magnitude) > max) throw new Error('CSS value outside supported range')
  }
}

function fontSize(value: string): void {
  const match = /^(\d*\.?\d+)(px|em|rem)$/.exec(value.trim())
  if (!match) throw new Error('Font size needs px, em or rem')
  const size = Number(match[1]) * (match[2] === 'px' ? 1 : 16)
  if (size < 8 || size > 96) throw new Error('Font size must be between 8px and 96px')
}

function lineHeight(value: string): void {
  const height = Number(value)
  if (!Number.isFinite(height) || height < 1 || height > 3) throw new Error('Line height must be between 1 and 3')
}

function fontWeight(value: string): void {
  if (!/^(?:[1-9]00|normal|bold|bolder|lighter)$/.test(value)) throw new Error('Invalid font weight')
}

const VALIDATORS: Array<[RegExp, (value: string) => void]> = [
  [/^(margin|padding|border|text-underline-offset)/, value => lengthValues(value, 160)],
  [/^box-shadow$/, value => lengthValues(value, 64, true)],
  [/^max-width$/, value => lengthValues(value, 2400)],
  [/^(letter-spacing|word-spacing)$/, value => lengthValues(value, 12, true)],
  [/^font-size$/, fontSize],
  [/^line-height$/, lineHeight],
  [/^font-weight$/, fontWeight],
]

export function validateCssBounds(property: string, value: string): void {
  for (const [pattern, validate] of VALIDATORS) {
    if (pattern.test(property)) validate(value)
  }
}
