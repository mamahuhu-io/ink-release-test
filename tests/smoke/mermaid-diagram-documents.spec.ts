import {
  FIRST_DIAGRAM,
  UPDATED_FIRST_DIAGRAM,
  SECOND_DIAGRAM,
  REPORTED_THEME_DIAGRAM,
  REPORTED_DATABASE_DIAGRAM,
  REPORTED_GANTT_DIAGRAM,
  REPORTED_TIMELINE_DIAGRAM,
  SYSTEM_OVERVIEW_DIAGRAM,
  INVALID_DIAGRAM,
  REPORTED_INVALID_DIAGRAM,
  MEASURED_MERMAID_DIAGRAM_CASES,
} from '../helpers/mermaidDiagramFixtures'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'
import { openFixtureDocument, reloadFixtureDocuments } from '../helpers/fixtureDocumentNavigation'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles



function writeReportedDiagram(filename: string, title: string, date: string, diagram: string): void {
  fixtureFiles.write(
    fixtureFiles.resolvePath(`note/${filename}`),
    ['---', 'Status: Active', `Date: ${date}`, '---', '', `# ${title}`, '', diagram, ''].join('\n'),
  )
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  writeReportedDiagram('mermaid-reported.md', 'Mermaid Reported', '2026-04-29T00:00:00', REPORTED_THEME_DIAGRAM)
  writeReportedDiagram('mermaid-database.md', 'Mermaid Database', '2026-06-21T00:00:00', REPORTED_DATABASE_DIAGRAM)
  writeReportedDiagram('mermaid-gantt.md', 'Mermaid Gantt', '2026-06-24T00:00:00', REPORTED_GANTT_DIAGRAM)
  writeReportedDiagram('mermaid-timeline.md', 'Mermaid Timeline', '2026-07-07T00:00:00', REPORTED_TIMELINE_DIAGRAM)
  await openFixtureDocumentRoot(page, tempDocumentRoot, { installedAiAgents: ['claude_code'] })
})

test.afterEach(async () => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

async function openNote(page: Page, title: string): Promise<void> {
  await openFixtureDocument(page, tempDocumentRoot, title)
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function toggleRawMode(page: Page, visibleSelector: '.bn-editor' | '.cm-content'): Promise<void> {
  await openCommandPalette(page)
  await executeCommand(page, 'Toggle Raw')
  await expect(page.locator(visibleSelector)).toBeVisible({ timeout: 5_000 })
}

async function getRawEditorContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    type CodeMirrorHost = Element & {
      cmTile?: {
        view?: {
          state: {
            doc: {
              toString(): string
            }
          }
        }
      }
    }

    const host = document.querySelector('.cm-content') as CodeMirrorHost | null
    return host?.cmTile?.view?.state.doc.toString() ?? host?.textContent ?? ''
  })
}

async function setRawEditorContent(page: Page, content: string): Promise<void> {
  await page.evaluate((nextContent) => {
    type CodeMirrorHost = Element & {
      cmTile?: {
        view?: {
          state: {
            doc: {
              length: number
            }
          }
          dispatch(update: {
            changes: {
              from: number
              to: number
              insert: string
            }
          }): void
        }
      }
    }

    const host = document.querySelector('.cm-content') as CodeMirrorHost | null
    const view = host?.cmTile?.view
    if (!view) return

    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: nextContent },
    })
  }, content)
}

async function expectRenderedDiagramCount(page: Page, count: number): Promise<void> {
  const diagrams = page.locator('figure.mermaid-diagram')
  await expect(diagrams.first()).toBeAttached()
  const diagramCount = await diagrams.count()
  for (let index = 0; index < diagramCount; index += 1) {
    const diagram = diagrams.nth(index)
    await diagram.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    await expect(diagram.locator('[data-testid="mermaid-diagram-viewport"] svg, pre[aria-label="Mermaid source"]')).toHaveCount(1, { timeout: 15_000 })
  }
  await expect(page.locator('[data-testid="mermaid-diagram-viewport"] svg')).toHaveCount(count, { timeout: 15_000 })
}

async function reloadDocuments(page: Page): Promise<void> {
  await reloadFixtureDocuments(page)
}

async function countLargeBlackFilledShapes(page: Page, diagramIndex: number): Promise<number> {
  return page.locator('[data-testid="mermaid-diagram-viewport"] svg').nth(diagramIndex).evaluate((svg) => {
    const shapes = Array.from(svg.querySelectorAll<SVGGraphicsElement>('rect,path,polygon'))

    return shapes.filter((shape) => {
      const box = shape.getBoundingClientRect()
      return getComputedStyle(shape).fill === 'rgb(0, 0, 0)'
        && box.width > 12
        && box.height > 8
    }).length
  })
}

function mermaidSvg(page: Page, diagramIndex: number): Locator {
  return page.locator('[data-testid="mermaid-diagram-viewport"] svg').nth(diagramIndex)
}

function mermaidBodyArtifacts(page: Page): Locator {
  return page.locator([
    'body > [data-ink-mermaid-render-host]',
    'body > [id^="ink-mermaid-"]',
    'body > [id^="dink-mermaid-"]',
    'body > [id^="iink-mermaid-"]',
  ].join(', '))
}

function mermaidNode(page: Page, diagramIndex: number, text: string): Locator {
  return mermaidSvg(page, diagramIndex).locator('.pele-node').filter({ hasText: text }).first()
}

async function computedCss(locator: Locator, property: 'background-color' | 'color' | 'fill' | 'stroke' | '--pele-bg' | '--pele-fg'): Promise<string> {
  return locator.evaluate((element, styleProperty) => (
    getComputedStyle(element).getPropertyValue(styleProperty)
  ), property)
}

async function switchToResolvedTheme(page: Page, mode: 'dark' | 'light'): Promise<void> {
  const root = page.locator('html')
  if (await root.getAttribute('data-theme') !== mode) {
    await page.getByTestId('status-theme-mode').click()
  }
  await expect(root).toHaveAttribute('data-theme', mode)
}

async function setDocumentZoom(page: Page, percent: number): Promise<void> {
  await page.evaluate((zoomPercent) => {
    const factor = zoomPercent / 100
    document.documentElement.style.setProperty('zoom', `${zoomPercent}%`)
    document.documentElement.style.setProperty('--ink-overlay-zoom-factor', String(factor))
    document.documentElement.style.setProperty('--ink-overlay-zoom-inverse', String(1 / factor))
    window.dispatchEvent(new Event('ink:zoom-change'))
  }, percent)
}

async function readDialogViewportBounds(page: Page) {
  return page.getByTestId('mermaid-diagram-dialog-viewport').evaluate((viewport) => {
    const rect = viewport.getBoundingClientRect()
    return {
      width: rect.width,
      height: rect.height,
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
    }
  })
}

async function dialogViewportFitsWindow(page: Page): Promise<boolean> {
  const bounds = await readDialogViewportBounds(page)
  const horizontallyContained = bounds.width <= bounds.windowWidth - 16
  const verticallyContained = bounds.height <= bounds.windowHeight - 16
  const stillFullscreenWidth = bounds.width >= bounds.windowWidth - 96
  const stillFullscreenHeight = bounds.height >= bounds.windowHeight - 96
  return horizontallyContained && verticallyContained && stillFullscreenWidth && stillFullscreenHeight
}

function mermaidNodeLabel(node: Locator): Locator {
  return node.locator('.pele-label').first()
}

async function labelFitsNode(node: Locator): Promise<boolean> {
  return node.evaluate((element) => {
    const shape = element.querySelector<SVGGraphicsElement>('rect, polygon, circle, ellipse, path')
    if (shape == null) throw new Error('Expected shape to be present')
    const label = element.querySelector<SVGGraphicsElement | HTMLElement>('.pele-label')
    if (label == null) throw new Error('Expected label to be present')
    const shapeBox = shape.getBoundingClientRect()
    const labelBox = label.getBoundingClientRect()
    return [
      labelBox.width <= shapeBox.width + 2,
      labelBox.height <= shapeBox.height + 2,
    ].every(Boolean)
  })
}

async function labelIsHorizontallyCenteredInNode(node: Locator): Promise<boolean> {
  return node.evaluate((element) => {
    const shape = element.querySelector<SVGGraphicsElement>('rect, polygon, circle, ellipse, path')
    if (shape == null) throw new Error('Expected shape to be present')
    const label = element.querySelector<SVGGraphicsElement | HTMLElement>('.pele-label')
    if (label == null) throw new Error('Expected label to be present')
    const shapeBox = shape.getBoundingClientRect()
    const labelBox = label.getBoundingClientRect()
    const shapeCenter = shapeBox.left + shapeBox.width / 2
    const labelCenter = labelBox.left + labelBox.width / 2
    return Math.abs(shapeCenter - labelCenter) <= 2
  })
}

async function readReportedDiagramMetrics(page: Page, diagramIndex: number) {
  const svg = mermaidSvg(page, diagramIndex)
  const scheduledNode = mermaidNode(page, diagramIndex, 'Other path')
  const scheduledShape = scheduledNode.locator('rect, polygon, circle, ellipse, path').first()
  const scheduledLabel = mermaidNodeLabel(scheduledNode)

  return {
    connectorStroke: await computedCss(svg.locator('.pele-edge > path').first(), 'stroke'),
    markerFill: await computedCss(svg.locator('.pele-marker').first(), 'fill'),
    scheduledFill: await computedCss(scheduledShape, 'fill'),
    scheduledStroke: await computedCss(scheduledShape, 'stroke'),
    scheduledTextFill: await computedCss(scheduledLabel, 'fill'),
    foreignObjectCount: await svg.locator('foreignObject').count(),
    labelsFit: [
      await labelFitsNode(scheduledNode),
      await labelFitsNode(mermaidNode(page, diagramIndex, 'Contract path')),
      await labelFitsNode(mermaidNode(page, diagramIndex, 'unscheduled clocking')),
    ].every(Boolean),
    text: await svg.evaluate((element) => element.textContent ?? ''),
  }
}

async function readDatabaseDiagramMetrics(page: Page, diagramIndex: number) {
  const svg = mermaidSvg(page, diagramIndex)
  const appNode = mermaidNode(page, diagramIndex, 'app')
  const databaseNode = mermaidNode(page, diagramIndex, 'DB Type')

  return {
    rectangleLabelCentered: await labelIsHorizontallyCenteredInNode(appNode),
    databaseLabelCentered: await labelIsHorizontallyCenteredInNode(databaseNode),
    databaseLabelFits: await labelFitsNode(databaseNode),
    foreignObjectCount: await svg.locator('foreignObject').count(),
    text: await svg.evaluate((element) => element.textContent ?? ''),
  }
}

async function readMermaidDiagramMetrics(page: Page, diagramIndex: number, nodeSelector: string) {
  const svg = mermaidSvg(page, diagramIndex)
  return svg.evaluate((element, selector) => {
    const viewBox = element.getAttribute('viewBox')?.split(/\s+/u).map(Number) ?? []
    const [, , width, height] = viewBox
    return {
      roleDescription: element.getAttribute('aria-roledescription'),
      width,
      height,
      text: element.textContent ?? '',
      nodeCount: element.querySelectorAll(selector).length,
    }
  }, nodeSelector)
}

async function expectMermaidDiagramMetrics({
  expectedNodeCount,
  expectedText,
  nodeSelector,
  page,
  roleDescription,
}: {
  expectedNodeCount: number
  expectedText: string
  nodeSelector: string
  page: Page
  roleDescription: string
}) {
  await expectRenderedDiagramCount(page, 1)
  await expect.poll(() => readMermaidDiagramMetrics(page, 0, nodeSelector)).toMatchObject({
    roleDescription,
    width: expect.any(Number),
    height: expect.any(Number),
    text: expect.stringContaining(expectedText),
    nodeCount: expectedNodeCount,
  })
  expect((await readMermaidDiagramMetrics(page, 0, nodeSelector)).width).toBeGreaterThan(0)
}

function readNoteBFile(): string {
  return fixtureFiles.read(path.join(tempDocumentRoot, 'note', 'note-b.md'))
}

test('Mermaid diagrams render when opening saved notes directly', async ({ page }) => {
  await openNote(page, 'Mermaid Reported')
  await expectRenderedDiagramCount(page, 1)
  await expect.poll(() => readReportedDiagramMetrics(page, 0)).toMatchObject({
    connectorStroke: 'rgb(98, 109, 126)',
    markerFill: 'rgb(98, 109, 126)',
    scheduledFill: 'rgb(255, 244, 214)',
    scheduledStroke: 'rgb(122, 91, 0)',
    scheduledTextFill: 'rgb(58, 44, 0)',
    foreignObjectCount: 0,
    labelsFit: true,
    text: expect.stringContaining('Linked to a planned shift?'),
  })
})

test('Mermaid database node labels stay centered inside cylinders', async ({ page }) => {
  await openNote(page, 'Mermaid Database')
  await expectRenderedDiagramCount(page, 1)
  await expect.poll(() => readDatabaseDiagramMetrics(page, 0)).toMatchObject({
    rectangleLabelCentered: true,
    databaseLabelCentered: true,
    databaseLabelFits: true,
    foreignObjectCount: 0,
    text: expect.stringContaining('DB Type'),
  })
})

for (const diagramCase of MEASURED_MERMAID_DIAGRAM_CASES) {
  test(diagramCase.name, async ({ page }) => {
    await openNote(page, diagramCase.documentTitle)
    await expectMermaidDiagramMetrics({ ...diagramCase, page })
  })
}

test('timeline clock labels render with diagram YAML configuration', async ({ page }) => {
  writeReportedDiagram('mermaid-frontmatter.md', 'Timeline Configuration', '2026-11-10', [
    '```mermaid', '---', 'title: Day', '---', 'timeline', '08:00 : Wake up', '```',
  ].join('\n'))
  await reloadFixtureDocuments(page)
  await openNote(page, 'Timeline Configuration')
  await expectRenderedDiagramCount(page, 1)
  await expect(mermaidSvg(page, 0)).toContainText('08:00')
  await expect(mermaidSvg(page, 0)).toContainText('Wake up')
})

test('fullscreen Mermaid diagrams keep the active Ink surface in dark mode', async ({ page }) => {
  await openNote(page, 'Mermaid Reported')
  await expectRenderedDiagramCount(page, 1)
  await switchToResolvedTheme(page, 'dark')

  const inlineViewport = page.getByTestId('mermaid-diagram-viewport').first()
  await expect.poll(() => computedCss(inlineViewport, 'background-color')).not.toBe('rgb(255, 255, 255)')
  const inlineBackground = await computedCss(inlineViewport, 'background-color')

  await page.getByTestId('mermaid-diagram').first().hover()
  await page.getByRole('button', { name: 'Open Mermaid diagram' }).first().click()

  const dialogViewport = page.getByTestId('mermaid-diagram-dialog-viewport')
  await expect(dialogViewport).toBeVisible()
  await expect.poll(() => computedCss(dialogViewport, 'background-color')).toBe(inlineBackground)
  for (const property of ['--pele-bg', '--pele-fg'] as const) {
    const inlineValue = await computedCss(inlineViewport.locator('svg'), property)
    expect(inlineValue).not.toBe('')
    await expect.poll(() => computedCss(dialogViewport.locator('svg'), property)).toBe(inlineValue)
  }
})

test('fullscreen Mermaid diagrams stay within the viewport while the app is zoomed', async ({ page }) => {
  await openNote(page, 'Mermaid Reported')
  await expectRenderedDiagramCount(page, 1)
  await setDocumentZoom(page, 120)

  await page.getByTestId('mermaid-diagram').first().hover()
  await page.getByRole('button', { name: 'Open Mermaid diagram' }).first().click()
  await expect(page.getByTestId('mermaid-diagram-dialog-viewport')).toBeVisible()

  await expect.poll(() => dialogViewportFitsWindow(page)).toBe(true)
})

test('Mermaid diagrams stay rendered after a document frontmatter reload', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await openNote(page, 'Mermaid Reported')
  await expectRenderedDiagramCount(page, 1)
  const filePath = path.join(tempDocumentRoot, 'note', 'mermaid-reported.md')
  const nextContent = fixtureFiles.read(filePath).replace('2026-04-29T00:00:00', '2026-04-30')
  fixtureFiles.write(filePath, nextContent)
  await reloadDocuments(page)
  await expect(page.locator('.bn-editor')).toBeVisible()

  await expect.poll(() => (
    fixtureFiles.read(path.join(tempDocumentRoot, 'note', 'mermaid-reported.md'))
  )).toMatch(/Date: "?2026-04-30"?/)
  await expectRenderedDiagramCount(page, 1)
  await expect(page.locator('[data-testid="mermaid-diagram-viewport"]').first()).toContainText('Linked to a planned shift?')
  expect(pageErrors).toEqual([])
})

test('Mermaid diagram clicks stay stable while a document root reload settles', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await openNote(page, 'Mermaid Reported')
  await expectRenderedDiagramCount(page, 1)
  await reloadDocuments(page)
  await mermaidSvg(page, 0).click()

  await expectRenderedDiagramCount(page, 1)
  await expect(page.locator('#ink-fatal-render-error')).toHaveCount(0)
  await expect(mermaidSvg(page, 0)).toContainText('Linked to a planned shift?')
  expect(pageErrors).toEqual([])
})

function diagramRoundTripSource(originalContent: string): string {
  return `${originalContent.trimEnd()}

${FIRST_DIAGRAM}

${REPORTED_THEME_DIAGRAM}

${INVALID_DIAGRAM}

${SECOND_DIAGRAM}

${SYSTEM_OVERVIEW_DIAGRAM}
`
}

test('Mermaid diagrams render, fall back, and round-trip through raw mode', async ({ page }) => {
  await openNote(page, 'Note B')
  await toggleRawMode(page, '.cm-content')

  const originalContent = await getRawEditorContent(page)
  const nextContent = diagramRoundTripSource(originalContent)

  await setRawEditorContent(page, nextContent)
  await expect.poll(readNoteBFile).toContain(FIRST_DIAGRAM)

  await toggleRawMode(page, '.bn-editor')
  await expectRenderedDiagramCount(page, 4)
  await expect.poll(() => countLargeBlackFilledShapes(page, 3)).toBe(0)
  await expect.poll(() => readReportedDiagramMetrics(page, 1)).toMatchObject({
    connectorStroke: 'rgb(98, 109, 126)',
    markerFill: 'rgb(98, 109, 126)',
    scheduledFill: 'rgb(255, 244, 214)',
    scheduledStroke: 'rgb(122, 91, 0)',
    scheduledTextFill: 'rgb(58, 44, 0)',
    foreignObjectCount: 0,
    labelsFit: true,
    text: expect.stringContaining('Linked to a planned shift?'),
  })
  await expect(page.locator('[data-testid="mermaid-diagram-error"]')).toHaveCount(1)
  await expect(page.locator('[data-testid="mermaid-diagram-error"]')).toContainText('not a diagram')

  await page.locator('[data-testid="mermaid-diagram"]').nth(3).hover()
  await page.getByRole('button', { name: 'Open Mermaid diagram' }).nth(3).click()
  await expect(page.locator('[data-testid="mermaid-diagram-dialog-viewport"] svg')).toBeVisible()
  await page.keyboard.press('Escape')

  await toggleRawMode(page, '.cm-content')
  const rawAfterRichMode = await getRawEditorContent(page)
  expect(rawAfterRichMode).toContain(FIRST_DIAGRAM)
  expect(rawAfterRichMode).toContain(REPORTED_THEME_DIAGRAM)
  expect(rawAfterRichMode).toContain(INVALID_DIAGRAM)
  expect(rawAfterRichMode).toContain(SECOND_DIAGRAM)
  expect(rawAfterRichMode).toContain(SYSTEM_OVERVIEW_DIAGRAM)

  await setRawEditorContent(page, rawAfterRichMode.replace(FIRST_DIAGRAM, UPDATED_FIRST_DIAGRAM))
  await expect.poll(readNoteBFile).toContain(UPDATED_FIRST_DIAGRAM)

  await toggleRawMode(page, '.bn-editor')
  await expectRenderedDiagramCount(page, 4)
  await expect(page.locator('[data-testid="mermaid-diagram-viewport"]').first()).toContainText('Published')

  await openNote(page, 'Note C')
  await openNote(page, 'Note B')
  await toggleRawMode(page, '.cm-content')

  const reopenedRaw = await getRawEditorContent(page)
  expect(reopenedRaw).toContain(UPDATED_FIRST_DIAGRAM)
  expect(reopenedRaw).toContain(REPORTED_THEME_DIAGRAM)
  expect(reopenedRaw).toContain(INVALID_DIAGRAM)
  expect(reopenedRaw).toContain(SECOND_DIAGRAM)
  expect(reopenedRaw).toContain(SYSTEM_OVERVIEW_DIAGRAM)
})

test('invalid reported Mermaid syntax recovers across source and AI panel rerenders', async ({ page }) => {
  await openNote(page, 'Note B')
  await toggleRawMode(page, '.cm-content')

  const originalContent = await getRawEditorContent(page)
  await setRawEditorContent(page, `${originalContent.trimEnd()}

${REPORTED_INVALID_DIAGRAM}
`)
  await expect.poll(readNoteBFile).toContain(REPORTED_INVALID_DIAGRAM)

  await toggleRawMode(page, '.bn-editor')
  await expect(page.locator('[data-testid="mermaid-diagram-error"]')).toContainText('## ABC')
  await expect(mermaidBodyArtifacts(page)).toHaveCount(0)
  await expect(page.locator('#ink-fatal-render-error')).toHaveCount(0)

  await page.getByRole('button', { name: 'Open the AI panel' }).click()
  await expect(page.getByTestId('ai-panel')).toBeVisible({ timeout: 5_000 })
  await toggleRawMode(page, '.cm-content')
  await toggleRawMode(page, '.bn-editor')
  await expect(page.locator('[data-testid="mermaid-diagram-error"]')).toContainText('## ABC')
  await expect(mermaidBodyArtifacts(page)).toHaveCount(0)

  const input = page.getByTestId('agent-input')
  await input.fill('Confirm the note is still usable.')
  await page.getByTestId('agent-send').click()
  await expect(page.getByTestId('ai-message').last()).toBeVisible({ timeout: 5_000 })
  await expect(mermaidBodyArtifacts(page)).toHaveCount(0)
  await expect(page.locator('#ink-fatal-render-error')).toHaveCount(0)
})
