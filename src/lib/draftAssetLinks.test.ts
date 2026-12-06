import { describe, expect, it } from 'vitest'
import { draftImageUrls, rewriteDraftAssets } from './draftAssetLinks'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'

describe('draft attachment links', () => {
  it('exports angle-delimited images and reference links without changing examples or YAML', () => {
    const htmlLikeMarkdownFixtures = ['---\nimage: asset://picture\n---\n\n![Preview](<asset://picture> "Original title")\n\n[Manual][manual]\n\n[manual]: <asset://manual> "PDF title"\n\n`![example](<asset://picture>)`\n\n```md\n[example]: asset://manual\n```\n', '---\nimage: asset://picture\n---\n\n![Preview](<attachments/picture.png> "Original title")\n\n[Manual][manual]\n\n[manual]: <attachments/manual.pdf> "PDF title"\n\n`![example](<asset://picture>)`\n\n```md\n[example]: asset://manual\n```\n']
    const source = htmlLikeMarkdownFixtures.at(0) ?? ''
    const links = [{ from: 'asset://picture', to: 'attachments/picture.png' }, { from: 'asset://manual', to: 'attachments/manual.pdf' }]
    expect(draftImageUrls(source)).toEqual(['asset://picture', 'asset://manual'])
    const portable = rewriteDraftAssets(source, links)
    expect(portable).toBe(htmlLikeMarkdownFixtures.at(1))
    const rendered = new DOMParser().parseFromString(renderToStaticMarkup(createElement(ReactMarkdown, null, portable)), 'text/html')
    expect(rendered.querySelector('img')?.getAttribute('src')).toBe('attachments/picture.png')
    expect(rendered.querySelector('a')?.getAttribute('href')).toBe('attachments/manual.pdf')
    expect(rendered.querySelector('img')?.getAttribute('title')).toBe('Original title')
    expect(rendered.querySelector('a')?.getAttribute('title')).toBe('PDF title')
  })
  it('rewrites image destinations while preserving fenced examples and inline code', () => {
    const source = '---\ntitle: Preserve\n---\n\n![real](asset://owned)\n\n```md\n![example](asset://owned)\n```\n\n`![inline](asset://owned)`\n'
    expect(rewriteDraftAssets(source, [{ from: 'asset://owned', to: 'attachments/pixel.png' }])).toBe(source.replace('![real](asset://owned)', '![real](attachments/pixel.png)'))
    expect(draftImageUrls(source)).toEqual(['asset://owned'])
  })
})
