function isNumericMantissa(value: string | undefined): boolean {
  return /^-?(?:\d+|\d+\.\d+|\.\d+)$/u.test(value ?? '')
}

function hasValidExponent(parts: string[]): boolean {
  const exponent = parts.at(1)
  return exponent === undefined || /^[+-]?\d+$/u.test(exponent)
}

function isNumericFormulaLiteral(value: string): boolean {
  const parts = value.split(/[eE]/u)
  return parts.length <= 2 && isNumericMantissa(parts[0]) && hasValidExponent(parts)
}

function percentFormulaLiteral(value: string): string | null {
  if (!/^-?[$€£]?\s*(?:[\d,]+|[\d,]+\.\d+)%$/u.test(value)) return null
  const parsed = Number.parseFloat(value.replace(/[$€£,\s%]/gu, ''))
  return Number.isFinite(parsed) ? String(parsed / 100) : null
}

export function normalizedNumericFormulaLiteral({ value }: { value: string }): string | null {
  const trimmed = value.trim()
  if (trimmed === '') return '0'
  if (isNumericFormulaLiteral(trimmed)) return trimmed
  const percent = percentFormulaLiteral(trimmed)
  if (percent !== null) return percent
  const normalized = trimmed.replace(/^[$€£]\s*/u, '').replace(/,/gu, '')
  return isNumericFormulaLiteral(normalized) ? normalized : null
}
