import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string

test.beforeEach(async ({ page }) => {
  folder = createFixtureDocumentRootCopy()
  writeFileSync(path.join(folder, 'theme-qa.md'), '# Theme QA\n\nA document for checking themes.\n')
  await openFixtureDocumentRoot(page, folder, { expectedReadyTitle: 'theme-qa.md' })
  await page.getByRole('button', { name: 'theme-qa.md', exact: true }).click()
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeVisible()
})
test.afterEach(() => removeFixtureDocumentRootCopy(folder))

async function openThemes(page: Page) {
  await triggerMenuCommand(page, 'app-settings')
  await expect(page.getByTestId('settings-custom-theme')).toBeVisible()
}

test('theme selection preserves the editor, typed content and undo history', async ({ page }) => {
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' Theme preservation probe.')
  const originalEditor = await editor.elementHandle()
  await openThemes(page)
  await page.getByTestId('settings-theme-package').click()
  await page.getByRole('option', { name: 'Paper', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-ink-theme', 'ink-paper')
  await expect(editor).toHaveCSS('font-size', '16px')
  await page.screenshot({ path: '/tmp/ink-theme-paper-settings.png', fullPage: true })
  expect(await originalEditor?.evaluate(node => node.isConnected)).toBe(true)
  await page.getByTestId('settings-save').click()
  await expect(editor).toContainText('Theme preservation probe.')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor).not.toContainText('Theme preservation probe.')
  await openThemes(page)
  await page.getByRole('button', { name: 'Restore default theme', exact: true }).click()
  await expect(editor).toHaveCSS('font-size', '15px')
})

test('imports JSON and rejects invalid files without losing the current theme', async ({ page }) => {
  await openThemes(page)
  const file = page.getByTestId('theme-import-file')
  await file.setInputFiles({ name: 'custom.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, id: 'smoke-theme', name: 'Smoke Theme', variants: { light: { colors: { 'surface-editor': '#f0f9f0' } } }, editor: { fontSize: 19 } })) })
  await expect(page.locator('html')).toHaveAttribute('data-ink-theme', 'smoke-theme')
  await expect(page.locator('.bn-editor')).toHaveCSS('font-size', '19px')
  await expect(page.locator('.editor__blocknote-container .bn-container')).toHaveCSS('background-color', 'rgb(240, 249, 240)')
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('Invalid theme')
  await expect(page.locator('html')).toHaveAttribute('data-ink-theme', 'smoke-theme')
})
