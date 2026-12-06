import { test, expect } from '@playwright/test'
import { executeCommand, openCommandPalette } from './helpers'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let folder: string

test.describe('Contribute modal', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const openedUrls: string[] = []
      Object.defineProperty(window, '__inkOpenedUrls', {
        configurable: true,
        value: openedUrls,
      })
      window.open = ((url?: string | URL | undefined) => {
        openedUrls.push(String(url ?? ''))
        return null
      }) as typeof window.open

      const copiedBundles: string[] = []
      Object.defineProperty(window, '__inkCopiedBundles', {
        configurable: true,
        value: copiedBundles,
      })
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copiedBundles.push(text)
          },
        },
      })
    })

    folder = createFixtureDocumentRootCopy()
    await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: "project" })
  })

  test.afterEach(() => removeFixtureDocumentRootCopy(folder))

  test('unconfigured channels stay hidden and diagnostics work with mouse and keyboard', async ({ page }) => {
    await openCommandPalette(page)
    await executeCommand(page, 'Contribute')

    await expect(page.getByTestId('feedback-dialog')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Contribute to Ink' })).toBeVisible()
    const dialog = page.getByTestId('feedback-dialog')
    for (const name of ['Check out Refactoring', 'Open Product Board', 'Open Discussions', 'Open Issues']) {
      await expect(dialog.getByRole('button', { name, exact: true })).toHaveCount(0)
    }
    await dialog.getByRole('button', { name: 'Copy Diagnostics', exact: true }).click()
    await expect.poll(async () => page.evaluate(() => (window as typeof window & { __inkCopiedBundles: string[] }).__inkCopiedBundles.length)).toBe(1)
    await page.keyboard.press('Space')
    await expect.poll(async () => page.evaluate(() => (window as typeof window & { __inkCopiedBundles: string[] }).__inkCopiedBundles.length)).toBe(2)
    expect(await page.evaluate(() => (window as typeof window & { __inkOpenedUrls: string[] }).__inkOpenedUrls)).toEqual([])

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('feedback-dialog')).not.toBeVisible()
    await openCommandPalette(page)
    await expect(page.locator('input[placeholder="Type a command..."]')).toBeVisible()
    await expect(page.locator('input[placeholder="Type a command..."]')).toBeFocused()
  })
})
