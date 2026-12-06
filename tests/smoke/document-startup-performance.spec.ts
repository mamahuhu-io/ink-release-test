import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke large folders mount bounded rows and open a document after filtering', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    for (let offset = 0; offset < 500; offset += 20) {
      await Promise.all(Array.from({ length: 20 }, async (_, item) => {
        const index = offset + item
        const response = await request.post('/api/documents/save', { data: {
          path: path.join(folder, `startup-${index.toString().padStart(4, '0')}.md`),
          content: `# Startup document ${index}\n\nIndependent content ${index}.\n`,
        } })
        expect(response.ok()).toBe(true)
      }))
    }
    await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'alpha-project.md' })
    const sidebar = page.locator('aside')
    await expect(sidebar.getByRole('button', { name: 'alpha-project.md', exact: true })).toBeVisible()
    expect(await sidebar.getByRole('button').count()).toBeLessThan(150)
    await sidebar.getByRole('textbox', { name: 'Search files', exact: true }).fill('startup-0499')
    await sidebar.getByRole('button', { name: 'startup-0499.md', exact: true }).click()
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Independent content 499.')
    const key = `markdown-editor:tabs:${folder}`
    const saved = await page.evaluate(key => globalThis.localStorage.getItem(key), key)
    expect(saved).toContain('startup-0499.md')
    // The fixture resets localStorage on every navigation; restore the captured session after it.
    await page.addInitScript(({ key, saved }) => {
      if (saved) globalThis.localStorage.setItem(key, saved)
    }, { key, saved })
    await page.reload()
    await expect(page.getByRole('tab', { name: 'startup-0499.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Independent content 499.')
  } finally {
    await page.close()
    removeFixtureDocumentRootCopy(folder)
  }
})
