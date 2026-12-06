import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let documentRoot: string

test.describe('Folder picker local options', () => {
  test.beforeEach(async ({ page }) => {
    documentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRoot(page, documentRoot, { expectedReadyTitle: 'alpha-project.md' })
    await expect(page.getByTestId('status-folder-trigger')).toBeVisible({ timeout: 10000 })
  })
  test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

  test('folder menu shows local folder options', async ({ page }, testInfo) => {
    await page.screenshot({ path: testInfo.outputPath('folder-picker-before.png'), fullPage: true })
    await page.getByTestId('status-folder-trigger').click()

    const menu = page.getByRole('dialog')
    await expect(menu.getByRole('button', { name: 'Open folder', exact: true })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Create folder', exact: true })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Clone Git repo', exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('folder-picker-menu-open.png'), fullPage: true })
  })

  test('folder menu exposes current hooks and reselects the recent folder', async ({ page }) => {
    const trigger = page.getByTestId('status-folder-trigger')
    await expect(trigger).toHaveText('Test Documents')
    await trigger.click()

    const recentFolder = page.getByTestId('folder-menu-item-Test Documents')
    await expect(recentFolder).toBeVisible()
    await recentFolder.click()

    await expect(recentFolder).not.toBeVisible()
    await expect(trigger).toHaveText('Test Documents')
    await expect(page.getByRole('button', { name: 'alpha-project.md', exact: true })).toBeVisible()
  })
})
