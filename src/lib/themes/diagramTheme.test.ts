import { describe, expect, it, vi } from 'vitest'
import { getDiagramTheme, publishDiagramTheme, subscribeDiagramTheme } from './diagramTheme'

describe('diagram palette invalidation', () => {
  it('ignores unrelated theme changes but publishes effective diagram colors', () => {
    publishDiagramTheme('light', {})
    const previous = getDiagramTheme()
    const listener = vi.fn()
    const unsubscribe = subscribeDiagramTheme(listener)

    publishDiagramTheme('light', { 'surface-sidebar': '#111111' })
    expect(getDiagramTheme()).toBe(previous)
    expect(listener).not.toHaveBeenCalled()

    publishDiagramTheme('dark', { 'diagram-node-background': '#223344' })
    expect(getDiagramTheme().variables['--pele-surface']).toBe('#223344')
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    publishDiagramTheme('light', {})
  })

  it('maps app color roles to Pele CSS variables', () => {
    publishDiagramTheme('dark', {
      'diagram-background': '#101112',
      'diagram-node-background': '#223344',
      'diagram-text': '#f0f1f2',
      'diagram-node-border': '#556677',
      'diagram-line': '#8899aa',
      'text-muted': '#99aabb',
      'accent-blue': '#667788',
    })

    const { variables } = getDiagramTheme()
    expect(variables).toMatchObject({
      '--pele-bg': '#101112',
      '--pele-surface': '#223344',
      '--pele-fg': '#f0f1f2',
      '--pele-border': '#556677',
      '--pele-line': '#8899aa',
      '--pele-muted': '#99aabb',
      '--pele-accent': '#667788',
    })

    publishDiagramTheme('light', {})
  })
})
