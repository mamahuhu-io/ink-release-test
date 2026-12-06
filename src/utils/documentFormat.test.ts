import { describe, expect, it } from 'vitest'
import {
  DOCUMENT_FORMAT_SHEET,
  DOCUMENT_FORMAT_TEXT,
  contentHasDisplayMetadata,
  contentHasSheetFormat,
  documentDisplaysAsSheet,
  documentFormatFromContent,
} from './documentFormat'

describe('noteFormat', () => {
  it('defaults to text when _display is missing', () => {
    expect(documentFormatFromContent('---\ntype: Sheet\n---\nMetric,January')).toBe(DOCUMENT_FORMAT_TEXT)
    expect(contentHasSheetFormat('---\ntype: Sheet\n---\nMetric,January')).toBe(false)
  })

  it('detects sheet display from _display frontmatter', () => {
    expect(documentFormatFromContent('---\ntype: Project\n_display: sheet\n---\nMetric,January')).toBe(DOCUMENT_FORMAT_SHEET)
    expect(contentHasSheetFormat('---\n_display: sheet\n---\nMetric,January')).toBe(true)
    expect(contentHasDisplayMetadata('---\n_display: sheet\n---\nMetric,January')).toBe(true)
  })

  it('keeps reading the legacy _format field for internal prototype notes', () => {
    expect(documentFormatFromContent('---\ntype: Project\n_format: sheet\n---\nMetric,January')).toBe(DOCUMENT_FORMAT_SHEET)
    expect(contentHasDisplayMetadata('---\n_format: sheet\n---\nMetric,January')).toBe(true)
  })

  it('prefers _display when both display markers are present', () => {
    expect(documentFormatFromContent('---\n_display: text\n_format: sheet\n---\nMetric,January')).toBe(DOCUMENT_FORMAT_TEXT)
  })

  it('resolves sheet display from content before entry metadata', () => {
    expect(documentDisplaysAsSheet({
      content: '---\n_display: sheet\n---\nMetric,January',
      display: 'text',
    })).toBe(true)
    expect(documentDisplaysAsSheet({
      content: '---\n_display: text\n---\nMetric,January',
      display: 'sheet',
    })).toBe(false)
  })

  it('falls back to entry display metadata when content has no display marker', () => {
    expect(documentDisplaysAsSheet({
      content: '---\ntype: Project\n---\nMetric,January',
      display: 'sheet',
    })).toBe(true)
    expect(documentDisplaysAsSheet({
      content: '---\ntype: Project\n---\nMetric,January',
      display: 'sheet',
      fileKind: 'binary',
    })).toBe(false)
  })
})
