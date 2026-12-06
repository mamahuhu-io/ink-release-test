import { describe, expect, it } from 'vitest'
import {
  injectFileAttachmentBlocks,
  preProcessFileAttachmentMarkdown,
  serializeFileAttachmentBlocks,
} from './fileAttachmentMarkdown'

function attachmentBlock(name: string, url: string, caption = '') {
  return { type: 'file', props: { name, url, caption }, children: [] }
}

describe('standalone attachment link format preservation', () => {
  it('roundtrips spaces, escaped label delimiters and quoted captions', () => {
    const markdown = serializeFileAttachmentBlocks({
      blocks: [attachmentBlock('project ] brief.pdf', 'attachments/project brief.pdf', 'say "hello"')],
      serializeOrdinaryBlocks: () => '',
    })
    const preprocessed = preProcessFileAttachmentMarkdown({ markdown })
    const paragraph = { type: 'paragraph', content: [{ type: 'text', text: preprocessed, styles: {} }] }
    expect(injectFileAttachmentBlocks([paragraph])).toEqual([
      expect.objectContaining({
        type: 'file',
        props: expect.objectContaining({
          name: 'project ] brief.pdf',
          url: 'attachments/project brief.pdf',
          caption: 'say "hello"',
        }),
      }),
    ])
  })

  it('preserves malformed angled links and captions as ordinary Markdown', () => {
    const markdown = serializeFileAttachmentBlocks({
      blocks: [attachmentBlock('project brief.pdf', 'attachments/project brief.pdf')],
      serializeOrdinaryBlocks: () => '',
    })
    const missingDelimiter = markdown.replace('>', '')
    const extraCaptionText = `${markdown.slice(0, -1)} "caption" extra)`
    expect(preProcessFileAttachmentMarkdown({ markdown: missingDelimiter })).toBe(missingDelimiter)
    expect(preProcessFileAttachmentMarkdown({ markdown: extraCaptionText })).toBe(extraCaptionText)
  })
})
