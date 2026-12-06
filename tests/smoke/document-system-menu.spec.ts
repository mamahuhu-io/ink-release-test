import path from 'node:path'
import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'
let folder: string
test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  await request.post('/api/documents/save', { data: { path: path.join(folder, 'menu.md'), content: 'Menu selection\n' } })
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'menu.md' })
  await page.getByRole('button', { name: 'menu.md', exact: true }).click()
})
test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('@smoke writing menu commands preserve selected text and save Markdown', async ({ page, request }) => {
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await expect(editor).toContainText('Menu selection')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await triggerMenuCommand(page, 'format-bold')
  await expect(editor.locator('strong')).toContainText('Menu selection')
  await triggerMenuCommand(page, 'paragraph-heading-2')
  await expect(editor.locator('h2')).toContainText('Menu selection')
  await triggerMenuCommand(page, 'format-link')
  await page.getByRole('textbox', { name: 'URL', exact: true }).fill('https://example.org')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.locator('a')).toHaveAttribute('href', 'https://example.org')
  await triggerMenuCommand(page, 'file-save')
  await expect.poll(async () => (await (await request.get('/api/documents/content', { params: { path: path.join(folder, 'menu.md') } })).json()).content).toContain('https://example.org')
  await triggerMenuCommand(page, 'paragraph-table')
  await expect(editor.locator('table')).toBeVisible()
  await triggerMenuCommand(page, 'paragraph-divider')
  await expect(editor.locator('hr')).toBeVisible()
  await triggerMenuCommand(page, 'edit-toggle-raw-editor')
  await expect(page.locator('.cm-content')).toBeVisible()
  await triggerMenuCommand(page, 'format-italic')
  await expect(page.locator('.cm-content')).toContainText('https://example.org')
})

test('@smoke file tree and command palette use document navigation', async ({ page }) => {
  await triggerMenuCommand(page, 'view-toggle-sidebar')
  await expect(page.locator('.app__sidebar')).toHaveCount(0)
  await triggerMenuCommand(page, 'view-toggle-sidebar')
  await expect(page.locator('.app__sidebar')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+p')
  await expect(page.getByPlaceholder('Type a command...')).toBeVisible()
  await page.keyboard.press('Escape')
  await triggerMenuCommand(page, 'file-rename')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'menu.md', exact: true })).toBeVisible()
})
