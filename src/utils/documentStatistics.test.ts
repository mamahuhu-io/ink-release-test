import { describe, expect, it } from 'vitest'
import { documentStatistics, selectionStatistics } from './documentStatistics'

describe('document statistics', () => {
  it('keeps the existing mixed-language body word count contract', () => {
    const source = '---\ntype: Note\n---\n# Title\n你好 hello world [[target]]'
    expect(documentStatistics(source).words).toBe(4)
  })

  it('counts Unicode code points, excludes line endings from characters and normalizes CRLF', () => {
    expect(documentStatistics('你 a😀\r\n\tb')).toEqual({
      words: 3, characters: 6, compactCharacters: 4, lines: 2,
    })
  })

  it('counts empty documents and trailing source lines consistently', () => {
    expect(documentStatistics('').lines).toBe(0)
    expect(documentStatistics('hello\n').lines).toBe(2)
    expect(documentStatistics('# Heading\n\n**body**').characters).toBe(17)
  })

  it('counts selected plain text without discarding a selected heading or wikilink label', () => {
    expect(selectionStatistics('Title 你好 world').words).toBe(4)
    expect(selectionStatistics('')).toBeNull()
  })

  it('does not strip a title from a plain-text document', () => {
    expect(documentStatistics('# Hello world', false).words).toBe(2)
    expect(documentStatistics('# Hello world').words).toBe(0)
  })
})
