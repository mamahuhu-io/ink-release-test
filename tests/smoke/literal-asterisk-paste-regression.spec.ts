import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles
let filePath: string

const sqlSnippet = 'SELECT * FROM OPENQUERY'
const linkedCodeMarkdown = '[`some-symbol`](https://example.com)'

function writePasteNote(documentRootPath: string): string {
  const fixtureFiles = new FixtureDocumentFiles(documentRootPath)
  const targetPath = fixtureFiles.resolvePath(path.join('note', 'literal-asterisk-paste.md'))
  fixtureFiles.write(targetPath, [
    '---',
    'Is A: Note',
    'Status: Active',
    '---',
    '',
    '# Literal Asterisk Paste',
    '',
    'Paste target',
    '',
  ].join('\n'))
  return targetPath
}

async function openNote(page: Page, title: string): Promise<void> {
  await page.locator("[data-testid=\"document-list-container\"]").getByText(title, { exact: true }).click()
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function pasteText(page: Page, text: string): Promise<void> {
  await page.evaluate(async (value) => {
    await navigator.clipboard.writeText(value)
  }, text)
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+V' : 'Control+V')
}

test.beforeEach(async ({ page, context }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  filePath = writePasteNote(tempDocumentRoot)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openFixtureDocumentRoot(page, tempDocumentRoot)
})

test.afterEach(async () => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('rich editor paste preserves literal SQL wildcard asterisks', async ({ page }) => {
  await openNote(page, 'Literal Asterisk Paste')

  const targetParagraph = page.locator('.bn-editor [data-content-type="paragraph"]').filter({ hasText: 'Paste target' }).first()
  await targetParagraph.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await pasteText(page, sqlSnippet)

  await expect(page.locator('.bn-editor')).toContainText(sqlSnippet, { timeout: 5_000 })
  await expect.poll(() => fixtureFiles.read(filePath), { timeout: 10_000 }).toContain(sqlSnippet)
  expect(fixtureFiles.read(filePath)).not.toContain('SELECT  FROM OPENQUERY')
})

test('rich editor paste preserves Markdown links with inline-code labels @smoke', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await openNote(page, 'Literal Asterisk Paste')

  const targetParagraph = page.locator('.bn-editor [data-content-type="paragraph"]').filter({ hasText: 'Paste target' }).first()
  await targetParagraph.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await pasteText(page, linkedCodeMarkdown)
  expect(pageErrors).toEqual([])

  const linkedCode = page.locator('.bn-editor a[href="https://example.com"] code', { hasText: 'some-symbol' })
  await expect(linkedCode).toBeVisible({ timeout: 5_000 })
  await expect.poll(() => fixtureFiles.read(filePath), { timeout: 10_000 }).toContain(linkedCodeMarkdown)
})
