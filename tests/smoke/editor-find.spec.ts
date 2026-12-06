import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string
const original = '# Find document\n\n项目**进度**说明 项目进度\n\n[Guide](https://hidden.test)\n\n## Folded\n\nAlpha beta Alpha\n\n```text\nAlpha\n```\n'

test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  const response = await request.post('/api/documents/save', { data: { path: path.join(folder, 'find.md'), content: original } })
  expect(response.ok()).toBe(true)
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'find.md' })
  await page.getByRole('button', { name: 'find.md', exact: true }).click()
  await expect(page.locator('.bn-editor')).toContainText('项目进度')
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('@smoke rendered find keeps the reading mode, highlights every match and does not save content', async ({ page, request }) => {
  await page.locator('.bn-editor').click()
  await triggerMenuCommand(page, "edit-find-in-document")
  const input = page.getByTestId('raw-editor-find-input')
  await input.fill('项目进度')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('1 / 2')
  await expect(page.locator('.raw-editor-codemirror')).toHaveCount(0)
  await expect(page.locator('.bn-editor .ink-find-match')).toHaveCount(3)
  await expect(input).toBeFocused()
  await page.getByRole('button', { name: 'Next match', exact: true }).click()
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('2 / 2')
  await input.press('Shift+Enter')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('1 / 2')
  await input.fill('hidden.test')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('No matches')
  await input.fill('Alpha')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('1 / 3')
  await page.screenshot({ path: '/tmp/ink-find-rendered.png' })
  await page.getByRole('button', { name: 'Close find', exact: true }).click()
  await expect(page.locator('.ink-find-match')).toHaveCount(0)
  const saved = await request.get('/api/documents/content', { params: { path: path.join(folder, 'find.md') } })
  expect((await saved.json()).content).toBe(original)
})

test('@smoke explicit source replacement preserves the query and highlights source matches', async ({ page }) => {
  await page.locator('.bn-editor').click()
  await page.keyboard.press('ControlOrMeta+f')
  const input = page.getByTestId('raw-editor-find-input')
  await input.fill('Alpha')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('1 / 3')
  await page.getByRole('button', { name: 'Replace in source…', exact: true }).click()
  await expect(page.locator('.cm-content')).toBeVisible()
  await expect(input).toHaveValue('Alpha')
  await expect(page.locator('.cm-content .ink-find-match')).toHaveCount(3)
  await expect(page.getByTestId('raw-editor-replace-input')).toBeVisible()
  await page.screenshot({ path: '/tmp/ink-find-source.png' })
  await triggerMenuCommand(page, 'edit-toggle-raw-editor')
  await expect(page.locator('.bn-editor')).toBeVisible()
  await expect(input).toHaveValue('Alpha')
  await expect(page.getByTestId('raw-editor-find-count')).toHaveText('1 / 3')
  await triggerMenuCommand(page, 'edit-toggle-raw-editor')
  await expect(page.locator('.cm-content')).toBeVisible()
  await page.getByTestId('raw-editor-replace-input').fill('Omega')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.locator('.cm-content')).toContainText('Omega beta Omega')
  await input.press('Escape')
  await expect(page.locator('.ink-find-match')).toHaveCount(0)
  await expect(page.locator('.cm-content')).toBeVisible()
})


test('find reveals a collapsed section and restores folding on close', async ({ page }) => {
  const editor = page.locator('.bn-editor')
  const heading = editor.locator('.bn-block-outer').filter({ has: page.getByRole('heading', { name: 'Folded', exact: true }) }).first()
  const paragraph = editor.locator('[data-content-type="paragraph"]').filter({ hasText: 'Alpha beta Alpha' })
  await heading.hover()
  const collapse = page.locator('.bn-side-menu button:has([data-test="headingCollapseToggle"])').first()
  await expect(collapse).toBeVisible()
  await collapse.click()
  await expect(paragraph).toBeHidden()
  await triggerMenuCommand(page, "edit-find-in-document")
  await page.getByRole('searchbox', { name: 'Find', exact: true }).fill('Alpha')
  await expect(paragraph).toBeVisible()
  await page.getByRole('button', { name: 'Close find', exact: true }).click()
  await expect(paragraph).toBeHidden()
})
