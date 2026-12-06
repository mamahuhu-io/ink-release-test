import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { expect, test, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles

const pastedNoteSource = [
  '---',
  'title: Pasted Toggle',
  '---',
  'First pasted line with punctuation: a*b [brackets].',
  'Second pasted line from an external editor.',
  'Third pasted line should stay adjacent.',
  '',
].join('\n')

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
    type CodeMirrorHost = Element & {
      cmTile?: {
        view?: {
          state: {
            doc: {
              toString(): string
            }
          }
        }
      }
    }

    const el = document.querySelector('.cm-content')
    if (!el) return ''
    const view = (el as CodeMirrorHost).cmTile?.view
    if (view) return view.state.doc.toString() as string
    return el.textContent ?? ''
  })
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  fixtureFiles.write(fixtureFiles.resolvePath('Pasted Toggle.md'), pastedNoteSource)
  await openFixtureDocumentRoot(page, tempDocumentRoot)
})

test.afterEach(async () => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('pasted multiline note source stays unchanged through raw and visual view toggles', async ({ page }) => {
  await openNote(page, 'Pasted Toggle')

  await openRawMode(page)
  await expect.poll(() => getRawEditorContent(page)).toBe(pastedNoteSource)

  await openBlockNoteMode(page)
  await openRawMode(page)

  const rawAfterRoundTrip = await getRawEditorContent(page)
  expect(rawAfterRoundTrip).toBe(pastedNoteSource)
  expect(rawAfterRoundTrip).not.toContain('\\\\\n')
  expect(rawAfterRoundTrip).not.toMatch(/\n{3,}/)
})
