import { describe, expect, it } from 'vitest'
import {
  FIRST_DIAGRAM,
  SECOND_DIAGRAM,
  REPORTED_THEME_DIAGRAM,
  REPORTED_DATABASE_DIAGRAM,
  REPORTED_GANTT_DIAGRAM,
  REPORTED_TIMELINE_DIAGRAM,
  SYSTEM_OVERVIEW_DIAGRAM,
  INVALID_DIAGRAM,
  REPORTED_INVALID_DIAGRAM,
} from '../../../tests/helpers/mermaidDiagramFixtures'
import { renderDiagram } from './renderDiagram'

function unwrapMermaidFence(fixture: string): string {
  const lines = fixture.split('\n')
  if (lines[0]?.trim().toLowerCase() === '```mermaid') lines.shift()
  if (lines.at(-1)?.trim() === '```') lines.pop()
  return lines.join('\n')
}

function renderFixture(name: string, fixture: string) {
  return renderDiagram({
    source: unwrapMermaidFence(fixture),
    idPrefix: `fixture-${name}`,
    maxWidth: 800,
  })
}

function svgText(svg: string): string {
  return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.textContent ?? ''
}

const SUCCESS_CASES = [
  { name: 'first', fixture: FIRST_DIAGRAM, type: 'flowchart', text: ['Draft', 'Saved'] },
  { name: 'sequence', fixture: SECOND_DIAGRAM, type: 'sequence', text: ['Alice', 'Bob', 'Hello'] },
  { name: 'theme', fixture: REPORTED_THEME_DIAGRAM, type: 'flowchart', text: ['Employee clocks in', 'Linked to a planned shift?'] },
  { name: 'database', fixture: REPORTED_DATABASE_DIAGRAM, type: 'flowchart', text: ['app', 'DB Type'] },
  { name: 'gantt', fixture: REPORTED_GANTT_DIAGRAM, type: 'gantt', text: ['Project Plan', 'Testing & Deployment'] },
  { name: 'timeline', fixture: REPORTED_TIMELINE_DIAGRAM, type: 'timeline', text: ['Dayflow · 7月7日', '08:00', 'Wake up', 'Focus block'] },
  { name: 'system-overview', fixture: SYSTEM_OVERVIEW_DIAGRAM, type: 'flowchart', text: ['Tauri v2 Window', 'React Frontend', 'Rust Backend'] },
] as const

describe('renderDiagram fixture compatibility', () => {
  it.each(SUCCESS_CASES)('renders the $name fixture as $type', async ({ fixture, name, text, type }) => {
    const result = await renderFixture(name, fixture)

    expect(result.type).toBe(type)
    expect(result.svg).toMatch(/^<svg[\s>]/u)
    expect(result.svg).not.toContain('pele-error')
    expect(svgText(result.svg)).toEqual(expect.stringContaining(text[0]))
    for (const expected of text.slice(1)) {
      expect(svgText(result.svg)).toContain(expected)
    }
  })

  it('renders timeline clock labels with YAML frontmatter', async () => {
    const result = await renderDiagram({
      source: '---\ntitle: Day\n---\ntimeline\n08:00 : Wake up',
      idPrefix: 'fixture-frontmatter',
      maxWidth: 800,
    })
    expect(result.type).toBe('timeline')
    expect(svgText(result.svg)).toContain('08:00')
    expect(svgText(result.svg)).toContain('Wake up')
  })

  it.each([
    { name: 'not-a-diagram', fixture: INVALID_DIAGRAM },
    { name: 'reported-invalid', fixture: REPORTED_INVALID_DIAGRAM },
  ])('rejects the $name fixture', async ({ fixture, name }) => {
    await expect(renderFixture(name, fixture)).rejects.toMatchObject({ name: 'PeleError' })
  })
})
