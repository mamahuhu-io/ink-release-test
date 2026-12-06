import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string

test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  const response = await request.post('/api/documents/save', { data: {
    path: path.join(folder, 'statistics.md'), content: '# Statistics\n\nHello world 你好\n',
  } })
  expect(response.ok()).toBe(true)
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'statistics.md' })
  await page.getByRole('button', { name: 'Expand note', exact: true }).click()
  await page.getByRole('button', { name: 'statistics.md', exact: true }).click()
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('statistics update after editing, preserve selection, and switch default units', async ({ page }) => {
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  const trigger = page.getByTestId('document-statistics-trigger')
  await expect(trigger).toHaveText('4 words')
  await trigger.click()
  await expect(page.getByRole('dialog', { name: 'Document statistics' })).toBeVisible()
  await page.screenshot({ path: '/tmp/ink-document-statistics.png' })
  await page.keyboard.press('Escape')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' extra')
  await expect(trigger).toHaveText('5 words')
  await page.keyboard.press('Shift+Home')
  await expect(trigger).toContainText('Selected')
  await trigger.click()
  await expect(page.getByText('Selection', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Source characters \(without whitespace\)/ }).click()
  await expect(trigger).toContainText('characters')
  await page.getByRole('button', { name: 'note-b.md', exact: true }).click()
  await expect(trigger).not.toContainText('Selected')
  await expect(trigger).toContainText('characters')
})

test('source selections, keyboard popover access and compact layout', async ({ page }) => {
  await triggerMenuCommand(page, 'edit-toggle-raw-editor')
  const editor = page.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  const trigger = page.getByTestId('document-statistics-trigger')
  await expect(trigger).toContainText('Selected')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Selection', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Source lines/ }).click()
  await expect(trigger).toContainText('4 lines')
  await page.setViewportSize({ width: 800, height: 700 })
  await expect(trigger).toBeVisible()
  await trigger.click()
  const bounds = await page.getByRole('dialog', { name: 'Document statistics' }).boundingBox()
  expect(bounds?.x).toBeGreaterThanOrEqual(0)
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(800)
  await page.screenshot({ path: '/tmp/ink-document-statistics-compact.png' })
})
