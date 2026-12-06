import { describe, expect, it } from 'vitest'
import { normalizeMermaidSourceForRender } from './mermaidRenderSource'

describe('normalizeMermaidSourceForRender', () => {
  it('encodes colons inside timeline period labels with a named entity', () => {
    const source = [
      'timeline',
      '    title Dayflow · 7月7日',
      '    08:00 : Wake up',
      '    09:30 : Focus block',
    ].join('\n')

    expect(normalizeMermaidSourceForRender(source)).toBe([
      'timeline',
      '    title Dayflow · 7月7日',
      '    08&colon;00 : Wake up',
      '    09&colon;30 : Focus block',
    ].join('\n'))
  })

  it.each(['\n', '\r\n'])('preserves YAML frontmatter while normalizing only timeline labels (%j)', (newline) => {
    const header = ['---', 'title: 08:00 : Day', 'config:', '  theme: dark', '---'].join(newline)
    expect(normalizeMermaidSourceForRender(`${header}${newline}timeline${newline}08:00 : Wake up`)).toBe(
      `${header}${newline}timeline${newline}08&colon;00 : Wake up`,
    )
  })

  it('leaves incomplete preambles and other diagram types untouched', () => {
    const sources = ['---\ntitle: Day\ntimeline\n08:00 : Wake up', '---\ntitle: Day\n---\nflowchart LR\nA[08:00] --> B']
    for (const source of sources) expect(normalizeMermaidSourceForRender(source)).toBe(source)
  })

  it('encodes every colon inside a period label', () => {
    expect(normalizeMermaidSourceForRender('timeline\n    10:00:30 : Long block')).toBe(
      'timeline\n    10&colon;00&colon;30 : Long block',
    )
  })

  it('leaves timeline title and metadata lines untouched', () => {
    const source = [
      'timeline',
      '    title Run: 08:00',
      '    accTitle: Clock labels',
      '    section Phase: one',
    ].join('\n')

    expect(normalizeMermaidSourceForRender(source)).toBe(source)
  })

  it('leaves non-timeline diagrams untouched', () => {
    const samples = [
      'flowchart LR\n    A[08:00] --> B',
      'gantt\n    title Project: plan\n    Task:a1, 2026-06-24, 7d',
      'sequenceDiagram\n    Alice->>Bob: Hello: there',
    ]

    for (const sample of samples) {
      expect(normalizeMermaidSourceForRender(sample)).toBe(sample)
    }
  })

  it('returns the original source when there is no timeline period line', () => {
    expect(normalizeMermaidSourceForRender('timeline\n    title Empty')).toBe('timeline\n    title Empty')
  })
})
