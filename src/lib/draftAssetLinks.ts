import { markdownLanguage } from '@codemirror/lang-markdown'
import { splitFrontmatter } from '../utils/wikilinks'

export interface DraftAssetLink { from: string; to: string }
const RESOURCE_PARENTS = new Set<string | undefined>(['Image', 'Link', 'LinkReference'])

/** Read syntax destinations only; code examples, titles and YAML remain byte-identical. */
export function mapDraftResourceUrls(content: string, transform: (url: string) => string | null): string {
  const [frontmatter, body] = splitFrontmatter(content)
  const changes: Array<{ from: number; to: number; value: string }> = []
  markdownLanguage.parser.parse(body).iterate({ enter(node) {
    if (node.name !== 'URL') return
    const parent = node.node.parent?.name
    if (!RESOURCE_PARENTS.has(parent)) return
    const angled = body[node.from] === '<' && body[node.to - 1] === '>'
    const from = node.from + (angled ? 1 : 0)
    const to = node.to - (angled ? 1 : 0)
    const value = transform(body.slice(from, to))
    if (value !== null) changes.push({ from, to, value })
  } })
  let result = body
  for (const change of changes.reverse()) result = result.slice(0, change.from) + change.value + result.slice(change.to)
  return frontmatter + result
}
export function draftImageUrls(content: string): string[] {
  const urls = new Set<string>()
  mapDraftResourceUrls(content, url => { urls.add(url); return null })
  return [...urls]
}
export function rewriteDraftAssets(content: string, links: readonly DraftAssetLink[]): string {
  const mapping = new Map(links.map(link => [link.from, link.to]))
  return mapDraftResourceUrls(content, url => {
    let current = url
    const seen = new Set<string>()
    while (mapping.has(current) && !seen.has(current)) {
      seen.add(current)
      current = mapping.get(current) ?? current
    }
    return current === url ? null : current
  })
}
