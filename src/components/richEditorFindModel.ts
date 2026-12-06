import type { Node } from '@tiptap/pm/model'
import { createEditorFindMatcher, type EditorFindOptions, type EditorFindResult } from '../utils/editorFind'

type TextSegment = { text: string; from: number }

function searchableSegments(doc: Node): TextSegment[] {
  const segments: TextSegment[] = []
  doc.descendants((block, position) => {
    if (!block.isTextblock) return true
    let segment: TextSegment | undefined
    block.forEach((inline, offset) => {
      if (!inline.isText) {
        segment = undefined
        return
      }
      if (!segment) {
        segment = { text: '', from: position + 1 + offset }
        segments.push(segment)
      }
      segment.text += inline.text ?? ''
    })
    return false
  })
  return segments
}

const textCache = new WeakMap<Node, TextSegment[]>()

export function findRichEditorMatches(doc: Node, query: string, options: EditorFindOptions): EditorFindResult {
  const matchText = createEditorFindMatcher(query, options)
  const validation = matchText('')
  if (!query || validation.error) return validation
  const segments = textCache.get(doc) ?? searchableSegments(doc)
  textCache.set(doc, segments)
  const matches: EditorFindResult['matches'] = []
  for (const segment of segments) {
    const result = matchText(segment.text)
    if (result.error) return { error: result.error, matches: [] }
    for (const match of result.matches) {
      matches.push({ ...match, from: segment.from + match.from, to: segment.from + match.to })
    }
  }
  return { error: null, matches }
}
