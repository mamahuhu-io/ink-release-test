/** Real document workflows against a disposable, test-owned filesystem root. */
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { openFixtureDocument, revealFixtureDocument } from '../helpers/fixtureDocumentNavigation'

let documentRoot: string
let files: FixtureDocumentFiles

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  documentRoot = createFixtureDocumentRootCopy()
  files = new FixtureDocumentFiles(documentRoot)
  await openFixtureDocumentRoot(page, documentRoot)
})

test.afterEach(async () => {
  removeFixtureDocumentRootCopy(documentRoot)
})

async function renameActiveDocumentFilename(page: Page, nextFilename: string) {
  await page.getByRole('button', { name: 'Document actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
  const filenameInput = page.getByRole('textbox', { name: 'Filename', exact: true })
  await expect(filenameInput).toBeVisible({ timeout: 5_000 })
  await filenameInput.fill(nextFilename)
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('tab', { selected: true })).toContainText(nextFilename, { timeout: 5_000 })
}

test('document tree loads entries from fixture files @smoke', async ({ page }) => {
  for (const title of ['Alpha Project', 'Note B', 'Note C', 'Team Meeting']) {
    await revealFixtureDocument(page, documentRoot, title)
  }
  await openFixtureDocument(page, documentRoot, 'Alpha Project')
  await expect(page.getByRole('heading', { name: 'Alpha Project', level: 1 })).toBeVisible({ timeout: 5_000 })
})

test('create document saves plain Markdown to disk', async ({ page }) => {
  const beforeFiles = new Set(files.listDirectory(documentRoot))
  await page.locator('.document-tabs').getByRole('button', { name: 'New document', exact: true }).click()
  const filename = (await page.getByRole('tab', { selected: true }).innerText()).trim()

  await expect(async () => {
    const createdFiles = files.listDirectory(documentRoot).filter(name => !beforeFiles.has(name) && name.endsWith('.md'))
    expect(createdFiles).toEqual([filename])
  }).toPass({ timeout: 5_000 })

  const createdFile = files.listDirectory(documentRoot).find(name => !beforeFiles.has(name) && name === filename)
  expect(createdFile).toBeTruthy()
  if (!createdFile) throw new Error('Created document is missing from the owned fixture root')
  const createdPath = files.resolvePath(createdFile)
  expect(files.read(createdPath)).toBe('')

  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await editor.click()
  await page.keyboard.insertText('Created document source.')
  await page.keyboard.press('Meta+s')
  await expect(async () => {
    expect(files.read(createdPath)).toContain('Created document source.')
  }).toPass({ timeout: 5_000 })
  expect(files.read(createdPath)).not.toContain('---')
})

test('rename document updates filename on disk', async ({ page }) => {
  await openFixtureDocument(page, documentRoot, 'Note B')
  await renameActiveDocumentFilename(page, 'note-b-renamed')
  const oldPath = files.resolvePath('note/note-b.md')
  const newPath = files.resolvePath('note/note-b-renamed.md')

  await expect(async () => {
    expect(files.exists(oldPath)).toBe(false)
    expect(files.exists(newPath)).toBe(true)
  }).toPass({ timeout: 5_000 })
  expect(files.read(newPath)).toContain('# Note B')
})

test('rename document updates wikilinks in other files', async ({ page }) => {
  await openFixtureDocument(page, documentRoot, 'Note B')
  await renameActiveDocumentFilename(page, 'note-b-updated')
  const newPath = files.resolvePath('note/note-b-updated.md')
  await expect(async () => {
    expect(files.exists(newPath)).toBe(true)
  }).toPass({ timeout: 5_000 })

  const alphaContent = files.read(files.resolvePath('project/alpha-project.md'))
  expect(alphaContent).toContain('[[note/note-b-updated]]')
  expect(alphaContent).not.toContain('[[note/note-b]]')
  expect(alphaContent).not.toContain('[[Note B]]')
})

test('editor shows real document content from disk', async ({ page }) => {
  await openFixtureDocument(page, documentRoot, 'Team Meeting')
  await expect(page.getByRole('heading', { name: 'Team Meeting', level: 1 })).toBeVisible({ timeout: 5_000 })
})
