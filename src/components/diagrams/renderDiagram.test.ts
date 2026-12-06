import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MOCK_RENDER_DIAGRAM_SVG } from '../../../tests/helpers/mermaidDiagramFixtures'
import {
  DEFAULT_DIAGRAM_FONT_FAMILY,
  DEFAULT_DIAGRAM_FONT_SIZE,
  renderDiagram,
} from './renderDiagram'

const peleMock = vi.hoisted(() => ({
  renderAsync: vi.fn(),
}))

vi.mock('pele/lazy', () => peleMock)

describe('renderDiagram', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    peleMock.renderAsync.mockResolvedValue({
      svg: MOCK_RENDER_DIAGRAM_SVG,
      type: 'flowchart',
      mermaidType: 'flowchart-v2',
    })
  })

  it('renders the source with Pele and returns the SVG string', async () => {
    const result = await renderDiagram({
      source: 'flowchart LR\nA --> B',
      idPrefix: 'ink-mermaid-diagram',
      maxWidth: 640,
    })

    expect(result).toEqual({
      svg: MOCK_RENDER_DIAGRAM_SVG,
      type: 'flowchart',
      mermaidType: 'flowchart-v2',
    })
    expect(peleMock.renderAsync).toHaveBeenCalledWith('flowchart LR\nA --> B', {
      idPrefix: 'ink-mermaid-diagram',
      maxWidth: 640,
      fontFamily: DEFAULT_DIAGRAM_FONT_FAMILY,
      fontSize: DEFAULT_DIAGRAM_FONT_SIZE,
      responsive: true,
      links: false,
      images: false,
    })
  })

  it('normalizes timeline clock labels before rendering', async () => {
    await renderDiagram({
      source: 'timeline\n    08:00 : Wake up',
      idPrefix: 'ink-mermaid-timeline',
      maxWidth: 640,
    })

    expect(peleMock.renderAsync).toHaveBeenCalledWith(
      'timeline\n    08&colon;00 : Wake up',
      expect.any(Object),
    )
  })

  it('forwards custom font settings', async () => {
    await renderDiagram({
      source: 'flowchart LR\nA --> B',
      idPrefix: 'ink-mermaid-custom',
      maxWidth: 480,
      fontFamily: 'Inter, sans-serif',
      fontSize: 14,
    })

    expect(peleMock.renderAsync).toHaveBeenCalledWith(
      'flowchart LR\nA --> B',
      expect.objectContaining({ fontFamily: 'Inter, sans-serif', fontSize: 14, maxWidth: 480 }),
    )
  })

  it('propagates render failures to the caller', async () => {
    peleMock.renderAsync.mockRejectedValueOnce(new Error('parse error'))

    await expect(renderDiagram({
      source: 'flowchart LR\nA --',
      idPrefix: 'ink-mermaid-invalid',
      maxWidth: 640,
    })).rejects.toThrow('parse error')
  })
})
