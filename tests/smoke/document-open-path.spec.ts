import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke opening a document through the picker preserves the current tab and handles Unicode paths', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const filename = '中文 document.md'
  const target = path.join(folder, filename)
  const content = '# Picked document\n\nUnicode path content.\n'
  const created = await request.post('/api/documents/save', { data: { path: target, content } })
  expect(created.ok()).toBe(true)
  try {
    await openFixtureDocumentRoot(page, folder, { expectedReadyTitle: filename })
    await page.getByRole('button', { name: 'Expand note', exact: true }).click()
    await page.getByRole('button', { name: 'note-b.md', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'note-b.md', exact: true })).toBeVisible()
    page.once('dialog', dialog => dialog.accept(target))
    await page.keyboard.press('ControlOrMeta+o')
    await expect(page.getByRole('tab', { name: filename, exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tab', { name: 'note-b.md', exact: true })).toBeVisible()
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Unicode path content.')
    const saved = await request.get('/api/documents/content', { params: { path: target } })
    expect((await saved.json()).content).toBe(content)
  } finally { removeFixtureDocumentRootCopy(folder) }
})
