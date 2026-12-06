import path from 'node:path'
import { expect, test } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const FIND_SHORTCUT = process.platform === 'darwin' ? 'Meta+F' : 'Control+F'

let tempDocumentRoot: string

test.describe('Git changes search keyboard toggle', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(60_000)
    tempDocumentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot, {
      modifiedFiles: ['event/team-meeting.md', 'project/alpha-project.md'].map(relativePath => ({
        path: path.join(tempDocumentRoot, relativePath),
        relativePath,
        status: 'modified',
      })),
    })
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.getByRole('button', { name: 'Changes', exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Files', exact: true })).toBeVisible()
    await expect(page.getByTestId("document-list-container").getByText('Team Meeting', { exact: true })).toBeVisible()
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('Cmd+F toggles note-list search and debounces filtering @smoke', async ({ page }) => {
    const noteList = page.getByTestId("document-list-container")

    await noteList.focus()
    await page.keyboard.press(FIND_SHORTCUT)

    const searchInput = page.locator('input:focus')
    await expect(searchInput).toHaveAttribute('placeholder', 'Search files')
    await expect(searchInput).toBeFocused()

    await page.keyboard.type('Team')
    await expect(page.getByTestId("document-list-search-loading")).toBeVisible()
    await expect(noteList.getByText('Team Meeting', { exact: true })).toBeVisible({ timeout: 5_000 })

    await page.keyboard.press(FIND_SHORTCUT)
    await expect(searchInput).toHaveCount(0)
    await expect(noteList).toBeFocused()
  })

  test('keyboard users can clear note-list search and continue searching @smoke', async ({ page }) => {
    const noteList = page.getByTestId("document-list-container")

    await noteList.focus()
    await page.keyboard.press(FIND_SHORTCUT)

    const searchInput = page.locator('input:focus')
    await expect(searchInput).toHaveAttribute('placeholder', 'Search files')
    await expect(searchInput).toBeFocused()

    await page.keyboard.type('Team')
    await expect(noteList.getByText('Team Meeting', { exact: true })).toBeVisible({ timeout: 5_000 })
    await expect(noteList.getByText('Alpha Project', { exact: true })).toHaveCount(0)

    await page.keyboard.press('Tab')
    const clearButton = page.getByRole('button', { name: 'Clear search' })
    await expect(clearButton).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(searchInput).toHaveValue('')
    await expect(searchInput).toHaveAttribute('placeholder', 'Search files')
    await expect(searchInput).toBeFocused()
    await expect(noteList.getByText('Alpha Project', { exact: true })).toBeVisible({ timeout: 5_000 })

    await page.keyboard.type('Alpha')
    await expect(noteList.getByText('Alpha Project', { exact: true })).toBeVisible()
  })
})
