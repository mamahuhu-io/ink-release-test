import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { triggerShortcutCommand } from './testBridge'

const SHEET_NOTE = [
  '---',
  'type: Note',
  '_display: sheet',
  '---',
  'Name,Value',
  'x,42',
  '',
].join('\n')

const PREVIOUS_NOTE = [
  '---',
  'type: Note',
  '---',
  '# Previous note',
  '',
  '```html height="80"',
  '<p>Durable block</p>',
  '```',
  '',
].join('\n')

let tempDocumentRoot: string

async function readRawSource(page: Page): Promise<string> {
  return page.evaluate(() => {
    const host = document.querySelector('[data-testid="raw-editor-codemirror"]') as (Element & {
      __cmView?: { state: { doc: { toString(): string } } }
    }) | null
    if (!host?.__cmView) throw new Error('Raw editor CodeMirror view is not mounted')
    return host.__cmView.state.doc.toString()
  })
}

async function readPersistedSource(page: Page, filePath: string): Promise<string> {
  return page.evaluate(async (pathToRead) => {
    const content = await window.__TAURI_INTERNALS__?.invoke('read_document_source', { path: pathToRead })
    return String(content ?? '')
  }, filePath)
}

async function seedNote(page: Page, filePath: string, content: string): Promise<void> {
  const response = await page.request.post('/api/documents/save', {
    data: { path: filePath, content },
  })
  expect(response.ok()).toBe(true)
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await seedNote(page, path.join(tempDocumentRoot, 'note', 'sheet-raw-previous.md'), PREVIOUS_NOTE)
  await seedNote(page, path.join(tempDocumentRoot, 'note', 'sheet-raw-data.md'), SHEET_NOTE)
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('sheet source survives raw-mode entry after a durable rich note @smoke', async ({ page }) => {
  const sheetPath = path.join(tempDocumentRoot, 'note', 'sheet-raw-data.md')

  await openFixtureDocument(page, tempDocumentRoot, 'sheet-raw-previous.md')
  await expect(page.locator('.bn-editor')).toContainText('Previous note', { timeout: 5_000 })

  await openFixtureDocument(page, tempDocumentRoot, 'sheet-raw-data.md')
  await expect(page.getByTestId('sheet-editor')).toBeVisible({ timeout: 5_000 })

  await triggerShortcutCommand(page, 'edit-toggle-raw-editor')
  await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible({ timeout: 5_000 })
  await expect.poll(() => readRawSource(page)).toBe(SHEET_NOTE)

  await triggerShortcutCommand(page, 'file-save')
  await expect.poll(() => readPersistedSource(page, sheetPath)).toBe(SHEET_NOTE)

  await triggerShortcutCommand(page, 'edit-toggle-raw-editor')
  await expect(page.getByTestId('sheet-editor')).toBeVisible({ timeout: 5_000 })
})
