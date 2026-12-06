import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy } from '../helpers/currentDocumentFlows'

let directory: string

test.beforeEach(async ({ page }) => { directory = await openDocumentFixture(page) })
test.afterEach(() => removeFixtureDocumentRootCopy(directory))

test('@smoke rich heading paste preserves the body without changing the filename', async ({ page, request }) => {
  const filename = await createPlainDocument(page)
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.evaluate(element => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/html', '<h1>Clear <em>heading</em></h1><p>Rich pasted body.</p>')
    clipboardData.setData('text/plain', 'Clear heading\nRich pasted body.')
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
  await expect(editor).toContainText('Clear heading')
  await expect(editor).toContainText('Rich pasted body.')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('Typing continues.')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Typing continues.')
  const content = await readDocumentSource(request, directory, filename)
  expect(content).toContain('Rich pasted body.')
  expect(content).toContain('# Clear')
  await expect(page.getByRole('tab', { selected: true })).toHaveText(filename)
})

test('@smoke rich and raw mode roundtrip retains text and remains editable', async ({ page, request }) => {
  const filename = await createPlainDocument(page)
  await page.keyboard.insertText('Initial rich body.')
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText('\n\nRaw follow-up.\n')
  await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await expect(editor).toContainText('Raw follow-up.')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' Rich final edit.')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Rich final edit.')
  const content = await readDocumentSource(request, directory, filename)
  expect(content).toContain('Initial rich body.')
  expect(content).toContain('Raw follow-up.')
})
