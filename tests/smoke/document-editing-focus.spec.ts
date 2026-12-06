import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy } from '../helpers/currentDocumentFlows'

let directory: string

test.beforeEach(async ({ page }) => { directory = await openDocumentFixture(page) })
test.afterEach(() => removeFixtureDocumentRootCopy(directory))

test('@smoke new document keeps typing focus after autosave and retains its filename', async ({ page, request }) => {
  const filename = await createPlainDocument(page)
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await page.keyboard.insertText('Deliberate')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Deliberate')
  await expect(editor).toBeFocused()
  await page.keyboard.insertText(' focus')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('Body after save.')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Body after save.')
  await expect(editor).toBeFocused()
  await expect(page.getByRole('tab', { selected: true })).toHaveText(filename)
  await expect(editor).toContainText('Deliberate focus')
})

test('@smoke consecutive new documents keep independent bodies without reselection', async ({ page, request }) => {
  const first = await createPlainDocument(page)
  await page.keyboard.insertText('First independent body.')
  await expect.poll(() => readDocumentSource(request, directory, first)).toContain('First independent body.')
  const second = await createPlainDocument(page)
  expect(second).not.toBe(first)
  await page.keyboard.insertText('Second independent body.')
  await expect.poll(() => readDocumentSource(request, directory, second)).toContain('Second independent body.')
  expect(await readDocumentSource(request, directory, first)).not.toContain('Second independent body.')
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeFocused()
})
