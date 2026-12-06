import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { openCommandPalette, sendShortcut } from './helpers'
import { openDeepLink } from './testBridge'

let tempDocumentRoot: string

test.beforeEach(() => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

async function openFileWithQuickOpen(page: Page, filename: string): Promise<void> {
  await sendShortcut(page, 'p', ['Control'])
  await expect(page.getByTestId('quick-open-palette')).toBeVisible({ timeout: 5_000 })
  await page.getByTestId('quick-open-palette').getByPlaceholder('Search files').fill(filename)
  await expect(page.getByTestId('quick-open-palette').getByText(filename, { exact: true })).toBeVisible({ timeout: 5_000 })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { name: filename, exact: true })).toHaveAttribute('aria-selected', 'true')
}

test('opens file deep links and keeps the retired item command unavailable', async ({ page }) => {
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot, { expectedReadyTitle: 'project' })

  await openFileWithQuickOpen(page, 'note-b.md')
  await openDeepLink(page, 'ink://test-vault/project/alpha-project.md')
  await expect(page.getByRole('tab', { name: 'alpha-project.md', exact: true })).toHaveAttribute('aria-selected', 'true')

  await openCommandPalette(page)
  await page.getByPlaceholder('Type a command...').fill('Copy deep link to current item')
  await expect(page.getByText('No matching commands', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await openDeepLink(page, 'ink://missing-vault/project/alpha-project.md')
  await expect(page.getByText('Deep link targets an unknown vault.')).toBeVisible({ timeout: 5_000 })
})
