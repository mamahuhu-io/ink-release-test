import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy, renameActiveDocument, writeDocumentSource } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('a rejected filename collision preserves both documents before a subsequent rename', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  const existing = '# Existing document\n'
  await writeDocumentSource(request, directory, 'existing-name.md', existing)
  const filename = await createPlainDocument(page)
  await page.keyboard.type('Unsaved content survives a collision.')
  await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Unsaved content survives a collision.')
  const before = await readDocumentSource(request, directory, filename)
  await page.getByRole('button', { name: 'Document actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Filename', exact: true })
  await input.fill('existing-name')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(input).not.toBeVisible()
  await expect(page.getByRole('tab', { selected: true })).toHaveText(filename)
  expect(await readDocumentSource(request, directory, 'existing-name.md')).toBe(existing)
  expect(await readDocumentSource(request, directory, filename)).toBe(before)
  await renameActiveDocument(page, '新的文件')
  await expect(page.getByRole('tab', { selected: true })).toHaveText('新的文件.md')
  expect(await readDocumentSource(request, directory, '新的文件.md')).toBe(before)
})
