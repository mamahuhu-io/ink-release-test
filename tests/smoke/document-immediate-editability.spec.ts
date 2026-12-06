import path from 'node:path'
import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument } from '../helpers/currentDocumentFlows'

let directory: string

test.beforeEach(async ({ page }) => { directory = await openDocumentFixture(page) })
test.afterEach(() => removeFixtureDocumentRootCopy(directory))

test('@smoke plain new documents accept immediate editing without type defaults', async ({ page, request }) => {
  const filename = await createPlainDocument(page)
  expect(await readDocumentSource(request, directory, filename)).toBe('')
  await page.keyboard.insertText('Immediate body.')
  await page.getByRole('button', { name: `Close tab ${filename}`, exact: true }).click()
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Immediate body.')
  expect(await readDocumentSource(request, directory, filename)).not.toContain('---')
  await expect(page.getByTestId('add-property-row')).toHaveCount(0)
})

test('@smoke an untouched document can be manually renamed and edited immediately', async ({ page, request }) => {
  const original = await createPlainDocument(page)
  await renameActiveDocument(page, 'immediate-manual')
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.click()
  await page.keyboard.insertText('Saved after untouched rename.')
  await page.getByRole('button', { name: 'Close tab immediate-manual.md', exact: true }).click()
  await expect.poll(() => readDocumentSource(request, directory, 'immediate-manual.md')).toContain('Saved after untouched rename.')
  expect((await request.get('/api/documents/content', { params: { path: path.join(directory, original) } })).ok()).toBe(false)
})
