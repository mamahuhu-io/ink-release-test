import { describe, expect, it } from 'vitest'
import {
  normalizeDocumentWidthMode,
  resolveDocumentWidthMode,
  toggleDocumentWidthMode,
} from './documentWidth'

describe('documentWidth', () => {
  it('normalizes supported width modes', () => {
    expect(normalizeDocumentWidthMode(' wide ')).toBe('wide')
    expect(normalizeDocumentWidthMode('NORMAL')).toBe('normal')
    expect(normalizeDocumentWidthMode('expanded')).toBeNull()
  })

  it('resolves document override before the default', () => {
    expect(resolveDocumentWidthMode('wide', 'normal')).toBe('wide')
    expect(resolveDocumentWidthMode(null, 'wide')).toBe('wide')
    expect(resolveDocumentWidthMode(null, 'expanded')).toBe('normal')
  })

  it('toggles between normal and wide', () => {
    expect(toggleDocumentWidthMode('normal')).toBe('wide')
    expect(toggleDocumentWidthMode('wide')).toBe('normal')
  })

})
