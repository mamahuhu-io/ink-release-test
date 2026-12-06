import type { EditorView } from '@codemirror/view'
import { expect, test, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'

let tempDocumentRoot: string

async function openNote(page: Page, title: string) {
  await page.locator("[data-testid=\"document-list-container\"]").getByText(title, { exact: true }).click()
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function openRawMode(page: Page) {
  await openCommandPalette(page)
  await executeCommand(page, 'Toggle Raw')
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 5_000 })
}

async function openBlockNoteMode(page: Page) {
  await openCommandPalette(page)
  await executeCommand(page, 'Toggle Raw')
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function getRawEditorContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.cm-content')
    if (!el) return ''

    const view = (el as Element & { cmTile?: { view?: EditorView } }).cmTile?.view
    if (!view) return el.textContent ?? ''

    return view.state.doc.toString()
  })
}

async function setRawEditorContent(page: Page, content: string) {
  await page.evaluate((nextContent) => {
    const el = document.querySelector('.cm-content')
    if (!el) return

    const view = (el as Element & { cmTile?: { view?: EditorView } }).cmTile?.view
    if (!view) return

    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: nextContent,
      },
    })
  }, content)
}

async function appendPlainFilenameParagraph(page: Page, value: string) {
  const lastBlock = page.locator('.bn-block-content').last()
  await expect(lastBlock).toBeVisible({ timeout: 5_000 })
  await lastBlock.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type(`${value} `)
  await page.waitForTimeout(700)
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRoot(page, tempDocumentRoot)
})

test.afterEach(async () => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('plain filename-like text typed in BlockNote stays plain through raw-mode round trips', async ({ page }) => {
  await openNote(page, 'Note B')
  await appendPlainFilenameParagraph(page, 'AGENTS.md')
  await appendPlainFilenameParagraph(page, 'docs/README.md')

  await openRawMode(page)

  const raw = await getRawEditorContent(page)
  expect(raw).toContain('AGENTS.md')
  expect(raw).toContain('docs/README.md')
  expect(raw).not.toMatch(/\[AGENTS\.md\]\(/)
  expect(raw).not.toMatch(/\[docs\/README\.md\]\(/)
})

test('explicit markdown links still render and round-trip intentionally', async ({ page }) => {
  await openNote(page, 'Note B')
  await openRawMode(page)

  const raw = await getRawEditorContent(page)
  const intentionalLink = '[Ink Docs](https://example.com/docs)'
  await setRawEditorContent(page, `${raw}\n\n${intentionalLink}\n`)
  await page.waitForTimeout(700)

  await openBlockNoteMode(page)
  await expect(page.locator('.bn-editor a[href="https://example.com/docs"]').last()).toContainText('Ink Docs')

  await openRawMode(page)
  await expect.poll(() => getRawEditorContent(page)).toContain(intentionalLink)
})
