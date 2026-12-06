import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('tab and document action tooltip interactions preserve editing and saved source', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await createPlainDocument(page)
  await page.keyboard.type('Source before tooltip interactions.')
  const actions = page.getByRole('button', { name: 'Document actions', exact: true })
  await actions.hover()
  await renameActiveDocument(page, 'long-document-filename-for-tooltip-interactions')
  const tab = page.getByRole('tab', { selected: true })
  await tab.hover()
  await tab.click()
  await page.locator('.bn-editor').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' Still editable.')
  await expect.poll(() => readDocumentSource(request, directory, 'long-document-filename-for-tooltip-interactions.md')).toContain('Still editable.')
  await expect(page.locator('.bn-editor')).toContainText('Source before tooltip interactions.')
  expect(errors).toEqual([])
})
