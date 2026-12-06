import process from 'node:process'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

type Mode = 'source' | 'rich'
async function newDraft(page: Page, mode: Mode) {
  await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
  if (mode === 'source') await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  const editor = page.locator(mode === 'source' ? '.cm-content:visible' : '.bn-editor[contenteditable="true"]:visible')
  await editor.click()
  return editor
}

for (const mode of ['source', 'rich'] as const) {
  test(`@smoke ${mode} draft undo and redo stay in the selected buffer`, async ({ page }) => {
    const folder = createFixtureDocumentRootCopy()
    const redoShortcut = mode === 'source' && process.platform === 'win32' ? 'Control+y' : 'ControlOrMeta+Shift+z'
    try {
      await openFixtureDocumentRootDesktopHarness(page, folder)
      const alpha = await newDraft(page, mode)
      await page.keyboard.insertText('Alpha baseline.')
      await newDraft(page, mode)
      await page.keyboard.insertText('Beta baseline.')
      const tabs = page.locator('.document-tabs').getByRole('tab')
      await tabs.nth(0).click()
      await expect(alpha).toContainText('Alpha baseline.')
      await alpha.click()
      await page.keyboard.press('ControlOrMeta+End')
      await page.keyboard.insertText(' Latest alpha.')
      await page.keyboard.press('ControlOrMeta+z')
      await expect(alpha).toContainText('Alpha baseline.')
      await expect(alpha).not.toContainText('Latest alpha.')
      await tabs.nth(1).click()
      await expect(alpha).toContainText('Beta baseline.')
      await expect(alpha).not.toContainText('Latest alpha.')
      await tabs.nth(0).click()
      await alpha.click()
      await page.keyboard.press(redoShortcut)
      await expect(alpha).toContainText('Latest alpha.')
      await tabs.nth(1).click()
      await expect(alpha).toContainText('Beta baseline.')
    } finally { removeFixtureDocumentRootCopy(folder) }
  })
}
