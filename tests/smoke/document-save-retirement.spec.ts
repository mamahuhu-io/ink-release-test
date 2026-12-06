import path from 'node:path'
import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke heading edits retain the filename and manual rename redirects later saves', async ({ page, request }) => {
  const directory = createFixtureDocumentRootCopy()
  const originalPath = path.join(directory, 'untitled-document-123.md')
  const renamedPath = path.join(directory, 'manual-name.md')
  const source = '# Chosen heading\n\nSaved body.\n'
  const read = async (filePath: string) => request.get('/api/documents/content', { params: { path: filePath } })
  try {
    const response = await request.post('/api/documents/save', { data: { path: originalPath, content: '' } })
    expect(response.ok()).toBe(true)
    await openFixtureDocumentRootDesktopHarness(page, directory)
    await page.getByRole('button', { name: 'untitled-document-123.md', exact: true }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content').click()
    await page.keyboard.insertText(source)
    await expect.poll(() => read(originalPath).then(r => r.json()).then(r => r.content)).toBe(source)
    await expect(page.getByRole('tab', { name: 'untitled-document-123.md', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Document actions', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Use wide document width', exact: true }).click()
    expect(await read(originalPath).then(r => r.json()).then(r => r.content)).toBe(source)
    await page.getByRole('button', { name: 'Document actions', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
    await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('manual-name')
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'manual-name.md', exact: true })).toBeVisible()
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('\nAfter manual rename.\n')
    await page.getByRole('button', { name: 'Close tab manual-name.md', exact: true }).click()
    await expect.poll(() => read(renamedPath).then(r => r.json()).then(r => r.content)).toContain('After manual rename.')
    expect((await read(originalPath)).ok()).toBe(false)
  } finally {
    removeFixtureDocumentRootCopy(directory)
  }
})
