import { expect, test, type Page, type Locator } from '@playwright/test'
import path from 'node:path'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { fixtureDocumentPath, openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { triggerMenuCommand } from './testBridge'

let folder: string

const placeholderCases = [
  { name: 'empty document', filename: 'empty-document.md', source: '' },
  { name: 'empty heading', filename: 'empty-heading.md', source: '' },
  { name: 'unfocused empty heading', filename: 'unfocused-empty-heading.md', source: '' },
  {
    name: 'trailing empty paragraph',
    filename: 'trailing-placeholder.md',
    source: "---\ncustom_owner: Keep exactly\n---\n# Print placeholder check\n\nEnter text or type '/' for commands\n\n- Bullet kept\n- Second bullet kept\n\n1. Number kept\n2. Second number kept\n\nBody before empty block.\n",
  },
]

const boundarySource = `${[
  '---\ncustom_owner: Keep exactly\ntype: Essay\n---',
  '# Native print verification',
  "Enter text or type '/' for commands",
  '## Theme heading',
  '- Bullet one retained\n- Bullet two retained',
  '1. Number one retained\n2. Number two retained',
  ...Array.from({ length: 11 }, (_, index) => `Paragraph ${String(index + 1).padStart(2, '0')}. This ordinary document body must remain readable across printed pages.${index === 10 ? ' Boundary continuation.' : ''}`),
  'End marker. Preserve this final body.',
].join('\n\n')}\n`

const printLayoutCases = [
  { filename: 'print-boundary.md', source: boundarySource },
  { filename: 'print-lists.md', source: '# Print lists\n\n- Level one\n  - Level two\n    - Level three\n\n1. Number one\n2. Number two\n' },
  { filename: 'print-forced-break.md', source: '# Deliberate pagination\n\nFirst page body.\n\nForced second page body.\n' },
  { filename: 'print-diagram.md', source: '# Diagram print\n\n```mermaid\nflowchart LR\n  A[Draft] --> B[Saved]\n```\n' },
]

async function hasPrintedPage(page: Page, pageNumber: number): Promise<boolean> {
  try {
    const pdf = await page.pdf({ format: 'A4', pageRanges: String(pageNumber), printBackground: false })
    return pdf.length > 0
  } catch (error) {
    if (error instanceof Error && error.message.includes('Page range exceeds page count')) return false
    throw error
  }
}

async function placeholderContent(emptyBlock: Locator): Promise<string> {
  return emptyBlock.evaluate(element => getComputedStyle(element, '::before').content)
}

test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  for (const scenario of [...placeholderCases, ...printLayoutCases]) {
    const response = await request.post('/api/documents/save', { data: { path: path.join(folder, scenario.filename), content: scenario.source } })
    expect(response.ok()).toBe(true)
  }
  await openFixtureDocumentRoot(page, folder)
  await openFixtureDocument(page, folder, 'Alpha Project')
  await triggerMenuCommand(page, 'app-settings')
  await page.getByTestId('theme-import-folder').setInputFiles(path.resolve('docs/themes/vue-package'))
  await page.getByTestId('settings-theme-light').click()
  await page.getByTestId('settings-save').click()
  await expect(page.locator('.bn-editor h2').first()).toHaveCSS('border-bottom-width', '1px')
  await page.evaluate(() => {
    window.print = () => {
      const root = document.documentElement
      root.dataset.pdfPrintCalls = String(Number(root.dataset.pdfPrintCalls ?? 0) + 1)
    }
  })
  await page.clock.install()
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

async function exportPdf(page: Page, count: number): Promise<void> {
  await page.getByRole('button', { name: 'Document actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Export PDF…', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-pdf-print-calls', String(count))
}

async function expectDocumentOnlyPrint(page: Page): Promise<void> {
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.app__sidebar')).toBeHidden()
  await expect(page.locator('.document-tabs')).toBeHidden()
  await expect(page.locator('[data-document-pdf-export-root="true"]')).toBeVisible()
  await expect(page.locator('.bn-editor')).toContainText('Alpha Project')
  await expect(page.locator('.bn-editor')).toHaveCSS('padding-bottom', '0px')
  await expect(page.locator('.bn-editor h2').first()).toHaveCSS('border-bottom-width', '0px')
}

test('document print stays document-only after a long save dialog and a cancelled retry', async ({ page }) => {
  await exportPdf(page, 1)
  await page.clock.fastForward(31_000)
  await expectDocumentOnlyPrint(page)

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })
  await expect(page.locator('.app__sidebar')).toBeVisible()
  await expect(page.locator('.bn-editor')).not.toHaveCSS('padding-bottom', '0px')
  await expect(page.locator('.bn-editor h2').first()).toHaveCSS('border-bottom-width', '1px')
  await exportPdf(page, 2)
  await page.clock.fastForward(61_000)
  await expectDocumentOnlyPrint(page)
})

test('export from source prepares the rendered document without changing its source', async ({ page, request }) => {
  const path = await fixtureDocumentPath(page, folder, 'Alpha Project')
  const source = async () => {
    const response = await request.get('/api/documents/content', { params: { path } })
    expect(response.ok()).toBe(true)
    return (await response.json()).content as string
  }
  const before = await source()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible()
  await exportPdf(page, 1)
  await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(0)
  await page.clock.fastForward(31_000)
  await expectDocumentOnlyPrint(page)
  expect(await source()).toEqual(before)
})

test('export from source preserves rendered Mermaid diagrams', async ({ page }) => {
  await openFixtureDocument(page, folder, 'print-diagram.md')
  const viewport = page.getByTestId('mermaid-diagram-viewport')
  await expect(viewport.locator('svg')).toBeVisible({ timeout: 15_000 })
  await exportPdf(page, 1)
  await page.emulateMedia({ media: 'print' })

  await expect(page.locator('[data-document-pdf-export-root="true"]')).toBeVisible()
  await expect(viewport.locator('svg')).toBeVisible()
  await expect(viewport.locator('.pele-node')).toHaveCount(2)
  await expect(viewport).toContainText('Draft')
  await expect(viewport).toContainText('Saved')
})

for (const scenario of placeholderCases) {
  test(`print excludes the ${scenario.name} hint and restores it after cancellation`, async ({ page, request }) => {
    await openFixtureDocument(page, folder, scenario.filename)
    let emptyBlock = page.locator('.bn-inline-content:has(> .ProseMirror-trailingBreak:only-child)').last()
    await emptyBlock.click()
    if (scenario.name.includes('empty heading')) {
      await page.keyboard.type('# ')
      emptyBlock = page.locator('.bn-block-content[data-content-type="heading"] .bn-inline-content:has(> .ProseMirror-trailingBreak:only-child)').first()
      await expect(emptyBlock).toBeVisible()
      await expect.poll(() => placeholderContent(emptyBlock)).toBe('"Title"')
      await page.keyboard.press('ControlOrMeta+s')
      await expect.poll(async () => {
        const response = await request.get('/api/documents/content', { params: { path: path.join(folder, scenario.filename) } })
        expect(response.ok()).toBe(true)
        return (await response.json()).content as string
      }).toMatch(/^#(?:\s|$)/)
    }
    if (scenario.name === 'unfocused empty heading') {
      await page.locator('.bn-block-content[data-content-type="paragraph"] .bn-inline-content').last().click()
    }
    const filePath = path.join(folder, scenario.filename)
    const beforeResponse = await request.get('/api/documents/content', { params: { path: filePath } })
    expect(beforeResponse.ok()).toBe(true)
    const before = (await beforeResponse.json()).content
    if (!scenario.name.includes('empty heading')) expect(before).toBe(scenario.source)
    await expect.poll(() => placeholderContent(emptyBlock)).not.toMatch(/^(none|normal|""|undefined)$/)
    const editingHint = await placeholderContent(emptyBlock)
    const markers = page.locator('.bn-block-content:is([data-content-type="bulletListItem"], [data-content-type="numberedListItem"])')
    const editingMarkers = await markers.evaluateAll(elements => elements.map(element => getComputedStyle(element, '::before').content))
    for (const marker of editingMarkers) expect(marker).not.toMatch(/^(none|normal|"")$/)

    await exportPdf(page, 1)
    await page.clock.fastForward(31_000)
    await page.emulateMedia({ media: 'print' })

    await expect.poll(() => placeholderContent(emptyBlock)).toBe('none')
    expect(await markers.evaluateAll(elements => elements.map(element => getComputedStyle(element, '::before').content))).toEqual(editingMarkers)
    if (scenario.name === 'trailing empty paragraph') {
      await expect(page.locator('.bn-editor')).toContainText("Enter text or type '/' for commands")
      await expect(page.locator('.bn-editor')).toContainText('Body before empty block.')
      expect(editingMarkers).toHaveLength(4)
    }
    const response = await request.get('/api/documents/content', { params: { path: path.join(folder, scenario.filename) } })
    expect(response.ok()).toBe(true)
    expect((await response.json()).content).toBe(before)

    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    await page.emulateMedia({ media: 'screen' })
    await emptyBlock.click()
    if (scenario.name === 'unfocused empty heading') {
      await page.locator('.bn-block-content[data-content-type="paragraph"] .bn-inline-content').last().click()
    }
    await expect.poll(() => placeholderContent(emptyBlock)).toBe(editingHint)
    await exportPdf(page, 2)
    await page.emulateMedia({ media: 'print' })
    await expect.poll(() => placeholderContent(emptyBlock)).toBe('none')
  })
}

test('print markers use visible foreground glyphs at every nesting level', async ({ page, request }) => {
  await openFixtureDocument(page, folder, 'print-lists.md')
  const bullets = page.locator('.bn-block-content[data-content-type="bulletListItem"]')
  await expect(bullets).toHaveCount(3)
  const screenMarkers = await bullets.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element, '::before')
    return { background: style.backgroundImage, color: style.color, size: style.fontSize }
  }))
  await exportPdf(page, 1)
  await page.emulateMedia({ media: 'print' })
  const printed = await bullets.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element, '::before')
    return { content: style.content, background: style.backgroundImage, color: style.color, size: parseFloat(style.fontSize) }
  }))
  expect(printed.map(marker => marker.content)).toEqual(['"•"', '"◦"', '"▪"'])
  for (const marker of printed) {
    expect(marker.background).toBe('none')
    expect(marker.size).toBeGreaterThan(0)
    expect(marker.color).not.toMatch(/transparent|rgba\([^)]*, 0\)/)
  }
  await expect(page.locator('.bn-block-content[data-content-type="numberedListItem"]')).toHaveCount(2)
  const response = await request.get('/api/documents/content', { params: { path: path.join(folder, 'print-lists.md') } })
  expect(response.ok()).toBe(true)
  expect((await response.json()).content).toBe(printLayoutCases[1].source)
  await page.emulateMedia({ media: 'screen' })
  expect(await bullets.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element, '::before')
    return { background: style.backgroundImage, color: style.color, size: style.fontSize }
  }))).toEqual(screenMarkers)
})

test('print excludes the status bar from page layout and restores it on screen', async ({ page }) => {
  const footer = page.getByTestId('status-bar')
  await expect(footer).toBeVisible()
  await exportPdf(page, 1)
  await page.emulateMedia({ media: 'print' })
  await expect(footer).toHaveCSS('display', 'none')
  expect(await footer.evaluate(element => element.getBoundingClientRect().height)).toBe(0)
  await page.emulateMedia({ media: 'screen' })
  await expect(footer).toBeVisible()
  await expect(footer).toHaveCSS('display', 'flex')
})

test('print page boundary fits its content without a trailing chrome-only page', async ({ page, request }) => {
  await openFixtureDocument(page, folder, 'print-boundary.md')
  await exportPdf(page, 1)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.bn-editor')).toContainText('End marker. Preserve this final body.')
  expect(await hasPrintedPage(page, 1)).toBe(true)
  expect(await hasPrintedPage(page, 2)).toBe(false)
  const response = await request.get('/api/documents/content', { params: { path: path.join(folder, 'print-boundary.md') } })
  expect(response.ok()).toBe(true)
  expect((await response.json()).content).toBe(boundarySource)
})

test('print preserves an intentional page break and its second page content', async ({ page }) => {
  await openFixtureDocument(page, folder, 'print-forced-break.md')
  const nextPage = page.locator('.bn-block-outer').filter({ hasText: 'Forced second page body.' }).first()
  await page.addStyleTag({ content: '@media print { .bn-editor > .bn-block-group > .bn-block-outer:nth-child(3) { break-before: page; } }' })
  await exportPdf(page, 1)
  await page.emulateMedia({ media: 'print' })
  await expect(nextPage).toHaveCSS('break-before', 'page')
  expect(await hasPrintedPage(page, 2)).toBe(true)
  expect(await hasPrintedPage(page, 3)).toBe(false)
  await expect(page.locator('.bn-editor')).toContainText('Forced second page body.')
})
