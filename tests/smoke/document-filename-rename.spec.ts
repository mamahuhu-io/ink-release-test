import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('@smoke saving a heading preserves the filename until an explicit rename', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const filename = await createPlainDocument(page)
  await page.keyboard.type('# Changed heading')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Body survives filename changes.')
  await page.keyboard.press('ControlOrMeta+s')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('# Changed heading')
  await expect(page.getByRole('tab', { selected: true })).toHaveText(filename)
  const source = await readDocumentSource(request, directory, filename)
  await renameActiveDocument(page, 'manual-document-name')
  await expect.poll(() => readDocumentSource(request, directory, 'manual-document-name.md')).toBe(source)
  await page.reload()
  await page.getByRole('button', { name: 'manual-document-name.md', exact: true }).click()
  await expect(page.getByRole('tab', { selected: true })).toHaveText('manual-document-name.md')
  await expect(page.locator('.bn-editor')).toContainText('Body survives filename changes.')
})
