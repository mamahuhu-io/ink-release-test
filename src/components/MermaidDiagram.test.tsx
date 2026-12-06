import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_COMMAND_EVENT_NAME, APP_COMMAND_IDS } from '../hooks/appCommandDispatcher'
import { publishDiagramTheme } from '../lib/themes/diagramTheme'
import {
  GANTT_DIAGRAM_SVG,
  RENDERED_DIAGRAM_SVG,
  SANITIZER_DIAGRAM_SVG,
} from '../../tests/helpers/mermaidDiagramFixtures'
import { MermaidDiagram } from './MermaidDiagram'

const renderDiagramMock = vi.hoisted(() => vi.fn())

vi.mock('./diagrams/renderDiagram', () => ({
  renderDiagram: renderDiagramMock,
}))

const REPORTED_GANTT_DIAGRAM = [
  'gantt',
  '    title Project Plan',
  '    dateFormat YYYY-MM-DD',
  '    section Phase 1',
  '    Requirements Analysis:a1, 2026-06-24, 7d',
  '    Design:a2, after a1, 5d',
  '    section Phase 2',
  '    Development:b1, after a2, 14d',
  '    Testing & Deployment:b2, after b1, 7d',
  '',
].join('\n')

function renderFlowchart(diagram = 'flowchart LR\nA --> B') {
  return render(
    <MermaidDiagram
      diagram={diagram}
      source={`\`\`\`mermaid\n${diagram}\n\`\`\``}
    />,
  )
}

describe('MermaidDiagram', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    publishDiagramTheme('light', {})
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('IntersectionObserver', undefined)
    renderDiagramMock.mockResolvedValue({ svg: RENDERED_DIAGRAM_SVG })
  })

  it('renders the SVG returned by the diagram renderer', async () => {
    renderFlowchart()

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull()
    })

    expect(renderDiagramMock).toHaveBeenCalledWith(expect.objectContaining({
      source: 'flowchart LR\nA --> B',
      idPrefix: expect.stringMatching(/^ink-mermaid-/),
      maxWidth: expect.any(Number),
    }))
    expect(renderDiagramMock.mock.calls[0][0].maxWidth).toBeGreaterThan(0)
  })

  it('uses a distinct id prefix for each diagram', async () => {
    render(
      <>
        <MermaidDiagram diagram={'flowchart LR\nA --> B'} source="first" />
        <MermaidDiagram diagram={'flowchart LR\nC --> D'} source="second" />
      </>,
    )

    await waitFor(() => {
      expect(renderDiagramMock).toHaveBeenCalledTimes(2)
    })

    const prefixes = renderDiagramMock.mock.calls.map(([options]) => options.idPrefix)
    expect(new Set(prefixes).size).toBe(2)
  })

  it('opens the rendered SVG in a lightbox', async () => {
    renderFlowchart()

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Open Mermaid diagram' }))
    expect(screen.getByTestId('mermaid-diagram-dialog-viewport').querySelector('svg')).not.toBeNull()
  })

  it('updates the portaled lightbox palette without rendering again', async () => {
    renderFlowchart()
    await waitFor(() => expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Open Mermaid diagram' }))
    const dialog = screen.getByRole('dialog')
    const renders = renderDiagramMock.mock.calls.length
    expect(dialog.style.getPropertyValue('--pele-bg')).toBe('#ffffff')
    await act(async () => publishDiagramTheme('dark', { 'diagram-node-background': '#123456' }))
    expect(dialog.style.getPropertyValue('--pele-bg')).toBe('#1e1e1e')
    expect(dialog.style.getPropertyValue('--pele-surface')).toBe('#123456')
    expect(renderDiagramMock).toHaveBeenCalledTimes(renders)
  })

  it('offers a raw editor action for editing the diagram source immediately', () => {
    const commands: string[] = []
    const handleCommand = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'string') {
        commands.push(event.detail)
      }
    }
    window.addEventListener(APP_COMMAND_EVENT_NAME, handleCommand)

    try {
      renderFlowchart()
      fireEvent.click(screen.getByRole('button', { name: 'Open the raw editor' }))

      expect(commands).toEqual([APP_COMMAND_IDS.editToggleRawEditor])
    } finally {
      window.removeEventListener(APP_COMMAND_EVENT_NAME, handleCommand)
    }
  })

  it('keeps rendered SVG pointer events inside the diagram block', async () => {
    const onBlockPointer = vi.fn()
    render(
      <div onClick={onBlockPointer} onMouseDown={onBlockPointer}>
        <MermaidDiagram diagram={'flowchart LR\nA --> B'} source="flowchart" />
      </div>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull()
    })

    const viewport = screen.getByTestId('mermaid-diagram-viewport')
    fireEvent.mouseDown(viewport)
    fireEvent.click(viewport)

    expect(onBlockPointer).not.toHaveBeenCalled()
  })

  it('keeps diagram text and nodes after sanitizing the SVG', async () => {
    renderDiagramMock.mockResolvedValueOnce({ svg: SANITIZER_DIAGRAM_SVG })

    renderFlowchart('flowchart LR\nA(["Employee clocks in"]) --> B')

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram-viewport')).toHaveTextContent('Employee clocks in')
    })
    expect(screen.getByText('Employee clocks in')).not.toHaveAttribute('onclick')
    expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('.pele-node')).not.toBeNull()
  })

  it('renders Gantt diagrams with a measurable width', async () => {
    renderDiagramMock.mockResolvedValueOnce({ svg: GANTT_DIAGRAM_SVG })

    render(
      <MermaidDiagram
        diagram={REPORTED_GANTT_DIAGRAM}
        source={`\`\`\`mermaid\n${REPORTED_GANTT_DIAGRAM}\`\`\``}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull()
    })

    const svg = screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')
    const [, , width] = svg?.getAttribute('viewBox')?.split(/\s+/u).map(Number) ?? []
    expect(width).toBeGreaterThan(0)
    expect(screen.getByTestId('mermaid-diagram-viewport')).toHaveTextContent('Testing & Deployment')
  })

  it('passes raw timeline source to the renderer', async () => {
    const diagram = 'timeline\n    title Dayflow · 7月7日\n    08:00 : Wake up\n    09:30 : Focus block'

    render(<MermaidDiagram diagram={diagram} source={`\`\`\`mermaid\n${diagram}\n\`\`\``} />)

    await waitFor(() => {
      expect(renderDiagramMock).toHaveBeenCalled()
    })

    expect(renderDiagramMock).toHaveBeenCalledWith(expect.objectContaining({ source: diagram }))
  })

  it('falls back to the original source when the renderer fails', async () => {
    renderDiagramMock.mockRejectedValueOnce(new Error('parse error'))

    renderFlowchart('flowchart LR\nA --')

    expect(await screen.findByText('Mermaid diagram unavailable')).toBeInTheDocument()
    expect(screen.getByLabelText('Mermaid source')).toHaveTextContent('flowchart LR')
  })

  it('does not leave render hosts or temporary SVG nodes in the document', async () => {
    renderDiagramMock.mockRejectedValueOnce(new Error('parse error'))

    renderFlowchart('flowchart TD\n## ABC')

    expect(await screen.findByText('Mermaid diagram unavailable')).toBeInTheDocument()
    expect(document.querySelector('[data-ink-mermaid-render-host]')).toBeNull()
    expect(document.querySelector('[id^="ink-mermaid-"]')).toBeNull()
    expect(document.querySelector('[id^="dink-mermaid-"]')).toBeNull()
    expect(document.querySelector('[id^="iink-mermaid-"]')).toBeNull()
  })

  it('updates the figure CSS variables without re-rendering the diagram', async () => {
    publishDiagramTheme('light', {})
    renderFlowchart()

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram')).toBeInTheDocument()
    })
    const figure = screen.getByTestId('mermaid-diagram')
    const rendersBeforeThemeChange = renderDiagramMock.mock.calls.length

    await act(async () => publishDiagramTheme('dark', {}))

    expect(figure.style.getPropertyValue('--pele-bg')).toBe('#1e1e1e')
    expect(renderDiagramMock.mock.calls.length).toBe(rendersBeforeThemeChange)
  })

  it('ignores unrelated theme changes', async () => {
    publishDiagramTheme('light', {})
    renderFlowchart()

    await waitFor(() => {
      expect(screen.getByTestId('mermaid-diagram')).toBeInTheDocument()
    })
    const figure = screen.getByTestId('mermaid-diagram')
    const backgroundBefore = figure.style.getPropertyValue('--pele-bg')
    const rendersBeforeThemeChange = renderDiagramMock.mock.calls.length

    await act(async () => publishDiagramTheme('light', { 'surface-sidebar': '#112233' }))

    expect(figure.style.getPropertyValue('--pele-bg')).toBe(backgroundBefore)
    expect(renderDiagramMock.mock.calls.length).toBe(rendersBeforeThemeChange)
  })
})
