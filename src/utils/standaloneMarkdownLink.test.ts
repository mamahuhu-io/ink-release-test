import { describe, expect, it } from 'vitest'
import { parseStandaloneMarkdownLink } from './standaloneMarkdownLink'

describe('standalone Markdown link parsing', () => {
  it('parses a portable attachment link', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/report.pdf)')).toEqual({
      label: 'report', destination: 'attachments/report.pdf', title: undefined,
    })
  })

  it('preserves indentation and an empty label', () => {
    expect(parseStandaloneMarkdownLink('   [](attachments/report.pdf)\t ')).toEqual({
      label: '', destination: 'attachments/report.pdf', title: undefined,
    })
  })

  it('preserves escaped delimiters and a quoted caption', () => {
    expect(parseStandaloneMarkdownLink('[a\\\\b](attachments/a\\)b.pdf "say \\"hi\\"")')).toEqual({
      label: 'a\\\\b', destination: 'attachments/a\\)b.pdf', title: 'say \\"hi\\"',
    })
  })

  it('preserves an empty caption', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/report.pdf "")')).toEqual({
      label: 'report', destination: 'attachments/report.pdf', title: '',
    })
  })

  it('accepts a bare trailing backslash as destination content', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/a\\)')).toEqual({
      label: 'report', destination: 'attachments/a\\', title: undefined,
    })
  })

  it('accepts ambiguous backslashes before a destination parenthesis', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/a\\\\)b)')).toEqual({
      label: 'report', destination: 'attachments/a\\\\)b', title: undefined,
    })
  })

  it('prefers a complete destination containing an escaped space', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/a\\ "caption")')).toEqual({
      label: 'report', destination: 'attachments/a\\ "caption"', title: undefined,
    })
  })

  it('preserves escaped destination whitespace before caption spacing', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/a\\  "caption")')).toEqual({
      label: 'report', destination: 'attachments/a\\ ', title: 'caption',
    })
  })

  it('falls back to a plain destination for empty angle brackets', () => {
    expect(parseStandaloneMarkdownLink('[report](<> "caption")')).toEqual({
      label: 'report', destination: '<>', title: 'caption',
    })
  })

  it('rejects excessive or tab indentation and separated delimiters', () => {
    expect(parseStandaloneMarkdownLink('    [report](attachments/report.pdf)')).toBeNull()
    expect(parseStandaloneMarkdownLink('\t[report](attachments/report.pdf)')).toBeNull()
    expect(parseStandaloneMarkdownLink('[report] (attachments/report.pdf)')).toBeNull()
  })

  it('leaves surrounding prose untouched', () => {
    expect(parseStandaloneMarkdownLink('prefix [report](attachments/report.pdf)')).toBeNull()
    expect(parseStandaloneMarkdownLink('[report](attachments/report.pdf) suffix')).toBeNull()
  })

  it('rejects malformed destinations and captions', () => {
    expect(parseStandaloneMarkdownLink('[report](attachments/report.pdf "unfinished)')).toBeNull()
    expect(parseStandaloneMarkdownLink('[report](attachments/a)b.pdf)')).toBeNull()
    expect(parseStandaloneMarkdownLink('[report](attachments/report.pdf)\n')).toBeNull()
  })

  it('rejects long ambiguous escapes without a backtracking expression', () => {
    const escapes = '\\'.repeat(40_000)
    expect(parseStandaloneMarkdownLink(`[report](attachments/${escapes} broken "unfinished)`)).toBeNull()
    expect(parseStandaloneMarkdownLink(`[${escapes}unfinished`)).toBeNull()
  })
})
