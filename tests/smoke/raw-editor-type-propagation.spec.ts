import { expect, test } from '@playwright/test'
import { openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, writeDocumentSource } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('source editing preserves type values across mode switches and reopening', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const source = '---\r\ntype: Hotel\r\nOwner: "[[Note B]]"\r\ncustom: untouched\r\n---\r\n# Metadata source\r\n'
  await writeDocumentSource(request, directory, 'metadata-source.md', source)
  await page.reload()
  await page.getByRole('button', { name: 'metadata-source.md', exact: true }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content').click()
  const edited = source.replace(/\r\n/g, '\n').replace('type: Hotel', 'type: Project')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(edited)
  await expect.poll(() => readDocumentSource(request, directory, 'metadata-source.md')).toBe(edited)
  await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.locator('.cm-content')).toContainText('type: Project')
  await page.reload()
  await page.getByRole('button', { name: 'metadata-source.md', exact: true }).click()
  expect(await readDocumentSource(request, directory, 'metadata-source.md')).toBe(edited)
  expect(edited.split('\n').filter(line => line === '---')).toHaveLength(2)
  await expect(page.getByTestId('editable-property')).toHaveCount(0)
})
