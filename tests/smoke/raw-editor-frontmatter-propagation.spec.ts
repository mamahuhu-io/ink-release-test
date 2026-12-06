import { expect, test } from '@playwright/test'
import { openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument, writeDocumentSource } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('raw source edits preserve dates, relationships and unknown metadata without a Properties panel', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const source = '---\r\nDate: 2026-10-29\r\ncreated: 2026-10-29T00:00:00+08:00\r\nOwner: "[[Note B]]"\r\nRelated to:\r\n  - "[[Note C]]"\r\nStatus: Done\r\ncustom: untouched\r\n---\r\n# Source document\r\n'
  await writeDocumentSource(request, directory, 'source-metadata.md', source)
  await page.reload()
  await page.getByRole('button', { name: 'source-metadata.md', exact: true }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  const raw = page.locator('.cm-content')
  await raw.click()
  const edited = `${source.replace(/\r\n/g, '\n')}\nEdited body.\n`
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(edited)
  await expect.poll(() => readDocumentSource(request, directory, 'source-metadata.md')).toBe(edited)
  await renameActiveDocument(page, 'retained-metadata')
  await expect.poll(() => readDocumentSource(request, directory, 'retained-metadata.md')).toBe(edited)
  await expect(page.getByTestId('editable-property')).toHaveCount(0)
})
