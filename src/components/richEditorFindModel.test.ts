import { describe, expect, it } from 'vitest'
import { Schema } from '@tiptap/pm/model'
import { findRichEditorMatches } from './richEditorFindModel'

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' }, paragraph: { content: 'inline*', group: 'block' },
    heading: { content: 'inline*', group: 'block' }, codeBlock: { content: 'text*', group: 'block' },
    table: { group: 'block', content: 'row+' }, row: { content: 'cell+' }, cell: { content: 'paragraph+' },
    text: { group: 'inline' }, inlineMath: { inline: true, group: 'inline', atom: true, attrs: { source: {} } },
  },
  marks: { bold: {}, link: { attrs: { href: {} } } },
})
const options = { regex: false, caseSensitive: false }

describe('rendered document matching', () => {
  it('matches Chinese across formatting boundaries with exact editor positions', () => {
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [
      schema.text('项目'), schema.text('进度', [schema.mark('bold')]), schema.text('说明 项目进度'),
    ])])
    expect(findRichEditorMatches(doc, '项目进度', options).matches).toEqual([
      { from: 1, to: 5, text: '项目进度' }, { from: 8, to: 12, text: '项目进度' },
    ])
  })
  it('searches labels and code without searching link URLs or formula attributes', () => {
    const doc = schema.node('doc', null, [
      schema.node('heading', null, schema.text('Guide')),
      schema.node('paragraph', null, [schema.text('Guide', [schema.mark('link', { href: 'https://hidden.test' })]), schema.node('inlineMath', { source: 'hidden' })]),
      schema.node('codeBlock', null, schema.text('Guide')),
    ])
    expect(findRichEditorMatches(doc, 'guide', options).matches).toHaveLength(3)
    expect(findRichEditorMatches(doc, 'hidden', options).matches).toEqual([])
    expect(findRichEditorMatches(doc, 'guide', { ...options, caseSensitive: true }).matches).toEqual([])
  })
  it('does not invent matches across block or atomic inline boundaries', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('a'), schema.node('inlineMath', { source: 'x' }), schema.text('b')]),
      schema.node('paragraph', null, schema.text('ab')),
    ])
    expect(findRichEditorMatches(doc, 'ab', options).matches).toHaveLength(1)
    expect(findRichEditorMatches(doc, '[', { ...options, regex: true }).error).toBe('Invalid regex')
  })
})


it('searches a long document consistently and updates after immutable document replacement', () => {
  const doc = schema.node('doc', null, Array.from({ length: 2500 }, () => schema.node('paragraph', null, schema.text('Alpha beta'))))
  const result = findRichEditorMatches(doc, 'alpha', options)
  expect(result.matches).toHaveLength(2500)
  expect(result.matches.at(-1)?.from).toBe(2499 * 12 + 1)
  const replacement = schema.node('doc', null, schema.node('paragraph', null, schema.text('Omega')))
  expect(findRichEditorMatches(replacement, 'alpha', options).matches).toHaveLength(0)
})


it('finds text in separate table cells without creating cross-cell matches', () => {
  const cell = (text: string) => schema.node('cell', null, schema.node('paragraph', null, schema.text(text)))
  const doc = schema.node('doc', null, schema.node('table', null, schema.node('row', null, [cell('Cell alpha'), cell('Cell beta')])))
  expect(findRichEditorMatches(doc, 'cell', options).matches).toHaveLength(2)
  expect(findRichEditorMatches(doc, 'alphaCell', options).matches).toHaveLength(0)
})
