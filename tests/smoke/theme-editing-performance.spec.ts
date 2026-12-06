import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('measures ordinary editing with callouts and highlights without theme parsing per keystroke', async ({ page, request }) => {
  test.setTimeout(90000)
  const folder = createFixtureDocumentRootCopy()
  try {
    const body = Array.from({ length: 160 }, (_, n) => `## Section ${n}\n\nParagraph ${n} with **bold** text and ==highlight==.\n\n> [!note] Note ${n}\n> A stable callout body.\n`).join('\n')
    const saved = await request.post('/api/documents/save', { data: { path: path.join(folder, 'performance.md'), content: `# Performance\n\n${body}` } })
    expect(saved.ok()).toBe(true)
    await openFixtureDocumentRoot(page, folder, { expectedReadyTitle: 'performance.md' })
    await page.getByRole('button', { name: 'performance.md', exact: true }).click()
    const editor = page.locator('.bn-editor[contenteditable="true"]')
    await expect(editor).toContainText('Section 159')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+End')
    const samples: number[] = []
    for (let i = 0; i < 16; i++) {
      const start = await page.evaluate(() => performance.now())
      await page.keyboard.insertText('x')
      const end = await page.evaluate(() => new Promise<number>(resolve => requestAnimationFrame(() => resolve(performance.now()))))
      if (i >= 4) samples.push(end - start)
    }
    const sorted = [...samples].sort((a,b) => a-b)
    const result = { samples, median: sorted[Math.floor(sorted.length/2)], p90: sorted[Math.floor(sorted.length*.9)], note: 'Local dev browser input-to-frame includes protocol overhead; comparative evidence, not a universal guarantee.' }
    await writeFile(`/tmp/ink-theme-performance-${process.env.INK_THEME_PERF_LABEL ?? 'after'}.json`, JSON.stringify(result,null,2))
    expect(await editor.locator('.ink-callout').count()).toBe(160)
  } finally { removeFixtureDocumentRootCopy(folder) }
})
