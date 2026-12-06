import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { expect, test } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

let documentRoot: string

test.beforeEach(async ({ page }) => {
  documentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, documentRoot)
})

test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

test('@smoke Git changes uses document labels and retains search and create actions', async ({ page }) => {
  const files = new FixtureDocumentFiles(documentRoot)
  const before = files.listDirectory(documentRoot)
  await page.getByRole('button', { name: 'Changes', exact: true }).click()
  await expect(page.getByRole('listbox', { name: 'Files', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Search files', exact: true }).click()
  const search = page.locator('input:focus')
  await expect(search).toHaveAttribute('placeholder', 'Search files')
  await search.fill('Alpha')
  await expect(search).toHaveValue('Alpha')
  await page.getByRole('button', { name: 'Search files', exact: true }).click()

  await page.getByTitle('New document', { exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(1)
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeVisible()
  await expect.poll(() => files.listDirectory(documentRoot).length).toBe(before.length + 1)
})
