import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let documentRoot: string

test.beforeEach(async ({ page }) => {
  documentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, documentRoot)
})

test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

test('@smoke palette creates one plain document with its existing shortcut and saves edits', async ({ page, request }) => {
  await triggerMenuCommand(page, 'view-command-palette')
  const palette = page.locator('[data-command-palette="true"]')
  await palette.getByPlaceholder('Type a command...').fill('new document')
  const create = palette.getByRole('button').filter({ has: page.getByText('New document', { exact: true }) })
  await expect(create).toHaveCount(1)
  await expect(create).toContainText(/(?:⌘|Ctrl\+)N/)
  await expect(palette.getByText('Document actions', { exact: true })).toBeVisible()
  await create.click()
  await expect(palette).not.toBeVisible()
  const tab = page.getByRole('tab')
  await expect(tab).toHaveCount(1)
  const filename = (await tab.innerText()).trim()
  const content = async () => {
    const response = await request.get('/api/documents/content', { params: { path: path.join(documentRoot, filename) } })
    expect(response.ok()).toBe(true)
    return (await response.json()).content
  }
  await expect.poll(content).toBe('')
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.click()
  await page.keyboard.insertText('Palette document regression.')
  await page.keyboard.press('ControlOrMeta+s')
  await expect.poll(content).toContain('Palette document regression.')
  expect(await content()).not.toContain('---')
})

test('document palette keeps retired type creation unavailable', async ({ page }) => {
  await triggerMenuCommand(page, 'view-command-palette')
  const palette = page.locator('[data-command-palette="true"]')
  const input = palette.getByPlaceholder('Type a command...')
  await expect(input).toBeFocused()
  await input.fill('new ty')
  await expect(palette.getByRole('button', { name: 'New Type', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(palette).not.toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
})
