import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { test, expect, type Page } from '@playwright/test'
import path from 'node:path'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let tempDocumentRoot: string

const BODY_ONLY_DOCUMENT_FILENAME = 'body-only-search-target.md'
const BODY_ONLY_QUERY = 'citrine-backlog-marker'

function addBodyOnlySearchDocument(documentRootDir: string) {
  const files = new FixtureDocumentFiles(documentRootDir)
  const directory = files.resolvePath('note')
  files.createDirectory(directory)
  files.write(path.join(directory, BODY_ONLY_DOCUMENT_FILENAME), [
    '# Body Only Search Target',
    '',
    'This opening paragraph deliberately omits the search phrase.',
    '',
    '## Research Log',
    '',
    `The hidden body term is ${BODY_ONLY_QUERY}, which should still make this document discoverable.`,
    '',
  ].join('\n'))
}

async function searchAndOpenByKeyboard(page: Page, query: string, filename: string) {
  await triggerMenuCommand(page, 'edit-find-in-folder')
  await expect(page.getByRole('button', { name: 'Close search', exact: true })).toBeVisible()
  const searchInput = page.locator('input:focus')
  await expect(searchInput).toHaveAttribute('placeholder', 'Search files')
  await searchInput.fill(query)
  const results = page.getByRole('listbox', { name: 'Search results', exact: true })
  const target = results.getByRole('option').filter({ has: page.getByText(filename, { exact: true }) })
  await expect(target).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  if (await target.getAttribute('aria-selected') !== 'true') await page.keyboard.press('ArrowDown')
  await expect(target).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Close search', exact: true })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: filename, exact: true })).toHaveAttribute('aria-selected', 'true')
}

test.describe('Document search visible content', () => {
  test.beforeEach(async ({ page }) => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
    addBodyOnlySearchDocument(tempDocumentRoot)
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await page.setViewportSize({ width: 1600, height: 900 })
  })

  test.afterEach(() => removeFixtureDocumentRootCopy(tempDocumentRoot))

  test('keyboard folder search matches title, excerpt, and document fields @smoke', async ({ page }) => {
    await searchAndOpenByKeyboard(page, 'Team Meeting', 'team-meeting.md')
    await searchAndOpenByKeyboard(page, 'referenced by Alpha Project', 'note-b.md')
    await searchAndOpenByKeyboard(page, 'Test User', 'team-meeting.md')
  })

  test('keyboard folder search finds body-only content matches @smoke', async ({ page }) => {
    await searchAndOpenByKeyboard(page, BODY_ONLY_QUERY, BODY_ONLY_DOCUMENT_FILENAME)
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText(BODY_ONLY_QUERY)
  })
})
