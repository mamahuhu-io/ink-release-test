import path from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string
test.afterEach(() => { if (folder) removeFixtureDocumentRootCopy(folder) })
test('theme contract preserves editor content, explicit highlights and mode typography', async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  const markdown = '# Theme fixture\n\n> [!important] Important\n> Keep this content.\n\n==Default highlight==\n\n==🟢Explicit green==\n\n- First\n- Second\n\n```mermaid\nflowchart LR\nA --> B\n```\n'
  const saved = await request.post('/api/documents/save', { data: { path: path.join(folder, 'theme-fixture.md'), content: markdown } })
  expect(saved.ok()).toBe(true)
  await openFixtureDocumentRoot(page, folder, { expectedReadyTitle: 'theme-fixture.md' })
  await page.getByRole('button', { name: 'theme-fixture.md', exact: true }).click()
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await expect(editor).toContainText('Keep this content.')
  const green = editor.locator('mark').filter({ hasText: 'Explicit green' })
  const explicitColor = await green.evaluate(node => getComputedStyle(node).backgroundColor)
  const original = await editor.elementHandle()
  await triggerMenuCommand(page, 'app-settings')
  await page.getByTestId('theme-import-folder').setInputFiles(path.resolve('docs/themes/adaptation-package'))
  await expect(page.locator('html')).toHaveAttribute('data-ink-theme', 'ink-adaptation-demo')
  await page.getByTestId('settings-theme-light').click()
  await expect(editor.locator('.ink-callout__header')).toHaveCSS('color', 'rgb(113, 51, 170)')
  await expect(editor.locator('mark').first()).toHaveCSS('background-color', 'rgb(255, 238, 153)')
  await expect(editor).toHaveCSS('--lists-indent-size', '24px')
  await expect(green).toHaveCSS('background-color', explicitColor)
  await page.getByTestId('settings-theme-dark').click()
  await expect(editor.locator('.ink-callout__header')).toHaveCSS('color', 'rgb(221, 187, 255)')
  // Computed custom properties may preserve var() in some engines; actual geometry is checked too.
  await expect(editor.locator('[data-content-type="bulletListItem"]').first()).toHaveCSS('--lists-indent-size', '32px')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('mermaid-diagram-viewport').locator('svg')).toBeVisible()
  await expect(page.getByTestId('mermaid-diagram-viewport').locator('.pele-node')).toHaveCount(2)
  await expect(page.getByTestId('mermaid-diagram-viewport')).toContainText('A')
  await expect(page.getByTestId('mermaid-diagram-viewport')).toContainText('B')
  expect(await original?.evaluate(node => node.isConnected)).toBe(true)
  await expect(editor).toContainText('Keep this content.')
  await page.screenshot({ path: '/tmp/ink-phase2-editor-dark.png', fullPage: true })
  const response = await request.get('/api/documents/content', { params: { path: path.join(folder, 'theme-fixture.md') } })
  expect((await response.json()).content).toContain('Keep this content.')
})
