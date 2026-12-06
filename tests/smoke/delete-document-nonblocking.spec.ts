import { test, expect } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { triggerShortcutCommand, triggerMenuCommand } from './testBridge'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'

let tempDocumentRoot: string

test.describe('responsive document deletion', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('keyboard delete keeps the app responsive while deletion is in flight @smoke', async ({ page }) => {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
    await expect(page.getByRole('heading', { name: 'Alpha Project', level: 1 })).toBeVisible({ timeout: 5_000 })

    let resumeDelete: () => void = () => { throw new Error('Deletion gate was not initialized') }
    const deletionGate = new Promise<void>((resolve) => { resumeDelete = resolve })
    let deleteRequestStarted = false
    await page.route('**/api/documents/delete', async (route) => {
      deleteRequestStarted = true
      await deletionGate
      await route.continue()
    })

    try {

      await triggerShortcutCommand(page, "document-delete")
      await expect(page.getByTestId('confirm-delete-dialog')).toBeVisible({ timeout: 5_000 })

      await expect(page.getByTestId('confirm-delete-btn')).toBeFocused()
      await page.keyboard.press('Enter')

      const progressNotice = page.getByTestId('delete-progress-notice')
      await expect(progressNotice).toContainText('Deleting document…')
      await expect.poll(() => deleteRequestStarted).toBe(true)

      await triggerShortcutCommand(page, 'file-quick-open')
      const quickOpenInput = page.getByTestId('quick-open-palette').getByRole('textbox')
      await expect(quickOpenInput).toBeVisible({ timeout: 5_000 })
      await quickOpenInput.fill('Note B')
      await page.keyboard.press('Enter')

      await expect(page.getByRole('heading', { name: 'Note B', level: 1 })).toBeVisible({ timeout: 5_000 })
      await expect(progressNotice).toBeVisible()
      resumeDelete()
      await expect(progressNotice).toHaveCount(0, { timeout: 5_000 })
      await expect(page.getByText('Document permanently deleted')).toBeVisible({ timeout: 5_000 })
    } finally {
      resumeDelete()
    }
  })

  test('document actions delete menu responds to a single pointer click @smoke', async ({ page }) => {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
    await expect(page.getByRole('heading', { name: 'Alpha Project', level: 1 })).toBeVisible({ timeout: 5_000 })

    await page.getByRole('button', { name: 'Document actions' }).click()
    const menu = page.getByRole('menu')
    const deleteItem = menu.getByRole('menuitem', { name: 'Delete file…' })
    await expect(deleteItem).toBeVisible({ timeout: 5_000 })

    await deleteItem.click()

    await expect(page.getByTestId('confirm-delete-dialog')).toBeVisible({ timeout: 5_000 })
    await expect(page.getByTestId('confirm-delete-btn')).toBeFocused()
  })
})


test('current document deletion confirms and reports in the selected language @smoke', async ({ page }) => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
    await triggerMenuCommand(page, 'view-command-palette')
    const palette = page.locator('[data-command-palette="true"]')
    await palette.getByPlaceholder('Type a command...').fill('Simplified Chinese')
    await palette.getByRole('button', { name: 'Switch Language to Simplified Chinese', exact: true }).click()
    await page.getByRole('button', { name: '文档操作', exact: true }).click()
    await page.getByRole('menuitem', { name: '删除文件…', exact: true }).click()
    const confirmation = page.getByTestId('confirm-delete-dialog')
    await expect(confirmation).toContainText('永久删除？')
    await expect(confirmation).toContainText('此操作无法撤销')
    await expect(confirmation).toContainText('如果此文件曾提交到 Git')
    await page.getByTestId('confirm-delete-btn').click()
    await expect(confirmation).not.toBeVisible()
    await expect(page.getByText('文档已永久删除', { exact: true })).toBeVisible()
  } finally {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  }
})
