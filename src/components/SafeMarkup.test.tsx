import { render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderMathToHtml } from '../utils/mathMarkdown'
import { renderDiagram } from './diagrams/renderDiagram'
import { SafeHtmlSpan, SafeSvgDiv } from './SafeMarkup'

describe('SafeSvgDiv', () => {
  it('removes legacy HTML, style elements and executable SVG content', () => {
    const svg = String.raw`<svg xmlns="http://www.w3.org/2000/svg"><style>text{fill:red}</style><foreignObject><div>HTML label</div></foreignObject><script>alert(1)</script><text onclick="alert(1)" style="fill:var(--pele-fg)">Safe label C:\notes</text></svg>`
    const { container } = render(<SafeSvgDiv svg={svg} />)
    expect(container.querySelector('text')).toHaveTextContent('Safe label C:\\notes')
    expect(container.querySelector('text')).toHaveAttribute('style', 'fill:var(--pele-fg)')
    expect(container.querySelector('text')).not.toHaveAttribute('onclick')
    expect(container.querySelector('style, foreignObject, svg div, script')).toBeNull()
    expect(container).not.toHaveTextContent('HTML label')
  })

  it('preserves real Pele diagram structure, labels, markers and class styles', async () => {
    const { svg } = await renderDiagram({
      source: [
        'flowchart LR',
        '  A[Draft] --> B[Saved]',
        '  classDef path fill:#fff4d6,stroke:#7a5b00,color:#3a2c00;',
        '  class B path;',
      ].join('\n'),
      idPrefix: 'safe-pele',
      maxWidth: 640,
    })
    const { container } = render(<SafeSvgDiv data-testid="sanitized-svg" svg={svg} />)

    await waitFor(() => expect(container.querySelector('svg.pele')).toBeInTheDocument())
    expect(container.querySelectorAll('.pele-node')).toHaveLength(2)
    expect(container.querySelector('.pele-marker')).toBeInTheDocument()
    expect(container.querySelector('.pele-shape-rect.path rect')?.getAttribute('style'))
      .toContain('fill:#fff4d6')
    expect(container.querySelector('script')).not.toBeInTheDocument()
  })
})

describe('SafeHtmlSpan', () => {
  it('preserves KaTeX SVG radicals used by square root notation', async () => {
    const markup = renderMathToHtml({ latex: '\\sqrt{x}', displayMode: false })
    const { container } = render(<SafeHtmlSpan markup={markup} />)

    await waitFor(() => expect(container.querySelector('.katex svg path')).toBeInTheDocument())
    expect(container.querySelector('.katex svg')).toHaveAttribute('viewBox')
    expect(container.querySelector('.katex svg')).toHaveAttribute('preserveAspectRatio')
  })

  it('continues to remove script elements from sanitized markup', async () => {
    const markup = String.raw`<span>safe C:\notes</span><script>alert('x')</script>`
    const { container } = render(<SafeHtmlSpan markup={markup} />)

    await waitFor(() => expect(container.querySelector('span')).toHaveTextContent('safe C:\\notes'))
    expect(container.querySelector('script')).not.toBeInTheDocument()
  })
})
