import { expect, test } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let documentRoot: string

test.beforeEach(async ({ page }) => {
  documentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, documentRoot, { installedAiAgents: ['claude_code'] })
})

test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

test('AI reference hint yields to suggestions and returns after mouse selection', async ({ page }) => {
  await triggerMenuCommand(page, 'view-command-palette')
  await page.locator('input[placeholder="Type a command..."]').pressSequentially(' prompt')
  const editor = page.getByTestId('command-palette-ai-input')
  const hint = page.getByText('Type [[ to insert a document reference inline.', { exact: true })
  await expect(editor).toBeFocused()
  await expect(hint).toBeVisible()
  await editor.pressSequentially(' [[Alpha')
  const suggestions = page.getByTestId('wikilink-menu')
  await expect(suggestions).toBeVisible()
  await expect(hint).toHaveCount(0)
  await suggestions.getByRole('button', { name: /Alpha Project/ }).click()
  await expect(editor.getByTestId('inline-wikilink-chip')).toContainText('Alpha Project')
  await expect(suggestions).toHaveCount(0)
  await expect(hint).toBeVisible()
  await expect(editor).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)
})
