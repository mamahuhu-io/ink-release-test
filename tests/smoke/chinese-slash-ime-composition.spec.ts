import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { expect, test } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

let tempDocumentRoot: string

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRoot(page, tempDocumentRoot)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('opens and runs a slash command committed by a Chinese IME', async ({ page }) => {
  await openFixtureDocument(page, tempDocumentRoot, 'Note B')
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })

  await page.locator('.bn-block-content').last().click()
  await page.keyboard.press('Enter')
  const paragraph = page.locator('.bn-block-content').last()

  const inserted = await paragraph.evaluate((element) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    const didInsert = document.execCommand('insertText', false, '/table')
    element.dispatchEvent(
      new CompositionEvent('compositionend', {
        bubbles: true,
        data: '/table',
      }),
    )
    return didInsert
  })

  expect(inserted).toBe(true)
  await expect(page.locator('#bn-suggestion-menu')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('.bn-block-content[data-content-type="table"]')).toBeVisible()
})
