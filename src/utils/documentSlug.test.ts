import { describe, expect, it } from 'vitest'
import { slugifyDocumentStem } from './documentSlug'

describe('slugifyNoteStem', () => {
  it('slugifies ASCII titles into lowercase path stems', () => {
    expect(slugifyDocumentStem('Weekly Review')).toBe('weekly-review')
  })

  it('preserves Unicode letters and digits', () => {
    expect(slugifyDocumentStem('你好')).toBe('你好')
    expect(slugifyDocumentStem('My Note 你好')).toBe('my-note-你好')
  })

  it('falls back to untitled when the title has no alphanumeric characters', () => {
    expect(slugifyDocumentStem('+++')).toBe('untitled')
    expect(slugifyDocumentStem('！？')).toBe('untitled')
  })
})
