import { describe, expect, it } from 'vitest'
import { normalizedNumericFormulaLiteral } from './sheetNumericFormulaLiteral'

describe('sheet numeric formula literals', () => {
  it.each([
    ['', '0'], ['   ', '0'], ['  -12.5  ', '-12.5'], ['.5', '.5'],
    ['-.5', '-.5'], ['01', '01'], ['1e3', '1e3'], ['-2.5E-4', '-2.5E-4'],
    ['1E+3', '1E+3'], ['$ 1,234.50', '1234.50'], ['€1,2', '12'],
    ['£-12', '-12'], ['12%', '0.12'], ['-£ 1,250.5%', '-12.505'],
    ['50.0%', '0.5'], [' ,5%', '0.05'], ['£1e3', '1e3'],
  ])('keeps the numeric meaning of %j', (value, expected) => {
    expect(normalizedNumericFormulaLiteral({ value })).toBe(expected)
  })

  it.each([
    '+1', '1.', '1e', '1e+', '1e2e3', 'NaN', 'Infinity', '0x10',
    '1.2.3', '.5%', '-,%%', '12 %', '$$1', 'ten', '1_000', '=SUM(A1)',
  ])('leaves %j as text', (value) => {
    expect(normalizedNumericFormulaLiteral({ value })).toBeNull()
  })

  it('handles a long invalid exponent without interpreting it as a numeric formula', () => {
    expect(normalizedNumericFormulaLiteral({ value: `${'1'.repeat(20000)}e+` })).toBeNull()
  })
})
