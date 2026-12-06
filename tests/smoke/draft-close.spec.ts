import { test, expect, type Dialog } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke draft close cancels, saves or discards without losing the source', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const target = `${folder}/saved-by-close.md`
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText('# Close decision\n\nRetain exact source.')
    const cancel = page.waitForEvent('dialog')
    page.once('dialog', dialog => dialog.accept('Cancel'))
    await page.getByRole('button', { name: 'Close tab Close decision', exact: true }).click()
    await cancel
    await expect(page.getByRole('tab', { name: 'Close decision', exact: true })).toBeVisible()
    await expect(page.locator('.cm-content:visible')).toContainText('Retain exact source.')
    const saveDialogs: string[] = []
    const chooseSave = async (dialog: Dialog) => {
      saveDialogs.push(dialog.message())
      await dialog.accept(dialog.message().includes('Discard') ? 'Save' : target)
    }
    page.on('dialog', chooseSave)
    await page.getByRole('button', { name: 'Close tab Close decision', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'Close decision', exact: true })).toHaveCount(0)
    await expect.poll(async () => (await (await request.get('/api/documents/content', { params: { path: target } })).json()).content).toContain('Retain exact source.')
    page.off('dialog', chooseSave)
    expect(saveDialogs).toHaveLength(2)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText('![image](data:image/png;base64,iVBORw0KGgo=)')
    const discard = page.waitForEvent('dialog')
    page.once('dialog', dialog => dialog.accept('Discard'))
    await page.getByRole('button', { name: 'Close tab Untitled document', exact: true }).click()
    await discard
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ink:browser-drafts:v1') ?? '[]').length)).toBe(0)
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Untitled document', exact: true })).toHaveCount(0)
  } finally { removeFixtureDocumentRootCopy(folder) }
})
