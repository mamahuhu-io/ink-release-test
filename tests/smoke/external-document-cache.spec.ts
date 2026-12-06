import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let documentRoot: string

test.describe('External document cache smoke tests', () => {
  test.beforeEach(async ({ page }) => {
    documentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRoot(page, documentRoot, { expectedReadyTitle: 'alpha-project.md' })
  })
  test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

  test('app loads with its document tree populated', async ({ page }) => {
    // UI presence does not independently prove the native cache algorithm.
    const tree = page.getByRole('tree')
    await expect(tree).toBeVisible({ timeout: 5_000 })
    await expect(tree.getByRole('button', { name: 'alpha-project.md', exact: true })).toBeVisible()
  })

  test('no .ink-cache.json text visible in the sidebar', async ({
    page,
  }) => {
    // The cache file should NOT appear anywhere in the sidebar.
    // Previously it lived inside the document folder; now it's external.
    const sidebar = page.getByRole('tree')
    await expect(sidebar).toBeVisible({ timeout: 5_000 })

    // No element in the sidebar should contain cache-related text
    const cacheText = sidebar.locator('text=.ink-cache')
    await expect(cacheText).toHaveCount(0)
  })
})
