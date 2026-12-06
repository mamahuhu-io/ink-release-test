import { renderAsync } from 'pele/lazy'
import { normalizeMermaidSourceForRender } from '../../utils/mermaidRenderSource'

export const DEFAULT_DIAGRAM_FONT_FAMILY = 'ui-sans-serif, system-ui, sans-serif'
export const DEFAULT_DIAGRAM_FONT_SIZE = 16

export interface DiagramRenderOptions {
  source: string
  idPrefix: string
  maxWidth: number
  fontFamily?: string
  fontSize?: number
}

export interface DiagramRenderResult {
  svg: string
  type?: string
  mermaidType?: string
}

export async function renderDiagram({
  source,
  idPrefix,
  maxWidth,
  fontFamily = DEFAULT_DIAGRAM_FONT_FAMILY,
  fontSize = DEFAULT_DIAGRAM_FONT_SIZE,
}: DiagramRenderOptions): Promise<DiagramRenderResult> {
  const result = await renderAsync(normalizeMermaidSourceForRender(source), {
    idPrefix,
    maxWidth,
    fontFamily,
    fontSize,
    responsive: true,
    links: false,
    images: false,
  })

  return { svg: result.svg, type: result.type, mermaidType: result.mermaidType }
}
