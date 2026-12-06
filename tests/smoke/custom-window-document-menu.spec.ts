import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('the custom titlebar stays in place while a document menu opens', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRoot(page, folder)
    // Exercise the same titlebar reservation that Windows and Linux use in Tauri.
    await page.evaluate(() => document.body.classList.add('custom-window-chrome'))
    await page.getByRole('button', { name: 'alpha-project.md', exact: true }).click()

    const trigger = page.getByRole('button', { name: 'Document actions', exact: true, includeHidden: true })
    await expect(trigger).toBeVisible()
    const bounds = await trigger.boundingBox()
    if (!bounds) throw new Error('Document actions trigger has no bounds')
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    await page.mouse.down()
    try {
      await expect(page.getByRole('menu')).toBeVisible()
      await expect(page.locator('body')).toHaveAttribute('data-scroll-locked', '1')
      const openBounds = await trigger.boundingBox()
      expect(openBounds?.y).toBe(bounds.y)
    } finally {
      await page.mouse.up()
    }

    const rename = page.getByRole('menuitem', { name: 'Rename filename', exact: true })
    await expect(rename).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await rename.click()
    await expect(page.getByRole('dialog', { name: 'Rename filename', exact: true })).toBeVisible()
  } finally {
    removeFixtureDocumentRootCopy(folder)
  }
})
