import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { dispatchShortcutEvent } from './testBridge'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles

test.beforeEach(() => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

async function openDocumentWithCmdP(page: Page): Promise<void> {
  await dispatchShortcutEvent(page, {
    key: 'p',
    code: 'KeyP',
    ctrlKey: false,
    metaKey: true,
    shiftKey: false,
    altKey: false,
    bubbles: true,
    cancelable: true,
  })
  await expect(page.getByTestId('quick-open-palette')).toBeVisible({ timeout: 5_000 })
}

test('quick open creates a note when the typed title has no matches @smoke', async ({ page }) => {
  const title = 'New Research Brief'
  const filePath = path.join(tempDocumentRoot, 'new-research-brief.md')

  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
  await openDocumentWithCmdP(page)
  await page.getByTestId('quick-open-palette').getByRole('textbox').fill(title)

  await expect(page.getByRole('button', { name: `Create document "${title}"` })).toBeVisible()
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('quick-open-palette')).not.toBeVisible({ timeout: 5_000 })
  await expect(page.getByRole('tab', { selected: true })).toContainText('new-research-brief', { timeout: 5_000 })
  await expect.poll(() => fixtureFiles.exists(filePath), { timeout: 5_000 }).toBe(true)
  const content = fixtureFiles.read(filePath)
  expect(content).toContain(`# ${title}`)
  expect(content).not.toContain('type: Note')
})
