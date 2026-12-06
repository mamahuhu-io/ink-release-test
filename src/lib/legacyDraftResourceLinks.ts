import { markdownLanguage } from '@codemirror/lang-markdown'
import { splitFrontmatter } from '../utils/wikilinks'
import type { DraftAssetLink } from './draftAssetLinks'

/** Compatibility with old rich-editor journals that emitted unescaped private paths. */
export function legacyDraftResourceLinks(content: string) {
  const [frontmatter, body] = splitFrontmatter(content)
  const code: Array<{ from: number; to: number }> = []
  markdownLanguage.parser.parse(body).iterate({ enter(node) {
    if (['InlineCode', 'FencedCode', 'CodeBlock', 'HTMLBlock'].includes(node.name)) {
      code.push({ from: node.from, to: node.to })
      return false
    }
  } })
  const links: Array<{ from: number; to: number; url: string }> = []
  for (const match of body.matchAll(/!\[[^\]\n]*\]\((\/[^)\n]+)\)/g)) {
    const url = match[1]
    if (!url.includes('/document-drafts/v1/') || !url.includes('/attachments/')) continue
    const start = match.index
    const end = start + match[0].length
    if (code.some(range => start < range.to && end > range.from)) continue
    links.push({ from: frontmatter.length + end - url.length - 1, to: frontmatter.length + end - 1, url })
  }
  return links
}

export function rewriteLegacyDraftResources(content: string, mappings: readonly DraftAssetLink[]): string {
  const mapping = new Map(mappings.map(link => [link.from, link.to]))
  let result = content
  for (const link of legacyDraftResourceLinks(content).reverse()) {
    const replacement = mapping.get(link.url)
    if (replacement) result = result.slice(0, link.from) + replacement + result.slice(link.to)
  }
  return result
}
