import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { triggerMenuCommand } from './testBridge'

let documentRoot: string
let files: FixtureDocumentFiles

test.beforeEach(async ({ page }) => {
  documentRoot = createFixtureDocumentRootCopy()
  files = new FixtureDocumentFiles(documentRoot)
  await openFixtureDocumentRootDesktopHarness(page, documentRoot)
})

test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

test('@smoke quick open creates a document with the current label', async ({ page }) => {
  const before = files.listDirectory(documentRoot).length
  await triggerMenuCommand(page, 'file-quick-open')
  await page.locator('input:focus').fill('Create Copy QA')
  await page.getByRole('button', { name: 'Create document "Create Copy QA"', exact: true }).click()
  await expect(page.getByTestId('quick-open-palette')).toHaveCount(0)
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(1)
  await expect.poll(() => files.listDirectory(documentRoot).length).toBe(before + 1)
})

test('@smoke document mode keeps retired wikilink creation suggestions disabled', async ({ page, request }) => {
  await page.getByRole('button', { name: 'alpha-project.md', exact: true }).click()
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await expect(editor).toBeVisible()
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('[[ReferenceCopyQA', { delay: 35 })
  await expect(editor).toContainText('[[ReferenceCopyQA')
  await triggerMenuCommand(page, 'file-save')
  await expect.poll(async () => (await (await request.get('/api/documents/content', {
    params: { path: files.resolvePath('project/alpha-project.md') },
  })).json()).content).toContain('[[ReferenceCopyQA')
  await expect(page.locator('.wikilink-menu')).toHaveCount(0)
  await expect(page.getByText('Create a new document called “ReferenceCopyQA”', { exact: true })).toHaveCount(0)
})
