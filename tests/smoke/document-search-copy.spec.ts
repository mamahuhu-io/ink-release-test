import { expect, test } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let documentRoot: string

test.beforeEach(async ({ page }) => {
  documentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, documentRoot)
})

test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

test('@smoke current search surfaces use file and document empty-state copy', async ({ page }) => {
  await triggerMenuCommand(page, 'edit-find-in-folder')
  await expect(page.getByText('Search document contents', { exact: true })).toBeVisible()
  await expect(page.getByText('Search across all note contents', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await triggerMenuCommand(page, 'file-quick-open')
  const query = page.locator('input:focus')
  await expect(query).toHaveAttribute('placeholder', 'Search files')
  await query.fill('unmatched-file-qa-75f9bd')
  await expect(page.getByText('No matching files', { exact: true })).toBeVisible()
  await expect(page.getByText('No matching notes', { exact: true })).toHaveCount(0)
})
