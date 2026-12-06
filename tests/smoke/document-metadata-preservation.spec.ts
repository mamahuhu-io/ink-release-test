import { expect, test } from '@playwright/test'
import { openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument, writeDocumentSource } from '../helpers/currentDocumentFlows'

let directory: string

test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('@smoke source edits and filename rename preserve unknown metadata and relationship fields', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const source = '---\ntype: Hotel\nOwner: "[[person/alice]]"\nHas Measures:\n  - "[[measure/revenue]]"\ncustom:\n  nested: untouched\n---\n# User title\n\nOriginal body.\n'
  await writeDocumentSource(request, directory, 'custom-data.md', source)
  await page.reload()
  await page.getByRole('button', { name: 'custom-data.md', exact: true }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content').click()
  const editedSource = `${source}\nAdditional body.\n`
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(editedSource)
  await expect.poll(() => readDocumentSource(request, directory, 'custom-data.md')).toBe(editedSource)
  await renameActiveDocument(page, 'custom-data-renamed')
  await expect.poll(() => readDocumentSource(request, directory, 'custom-data-renamed.md')).toBe(editedSource)
  await expect(page.getByTestId('missing-type-warning')).toHaveCount(0)
  await expect(page.getByTestId('editable-property')).toHaveCount(0)
})
