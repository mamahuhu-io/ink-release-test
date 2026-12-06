import { expect, type Page } from '@playwright/test'
import path from 'node:path'

export async function fixtureDocumentPath(page: Page, root: string, title: string): Promise<string> {
  const handle = await page.waitForFunction(async ({ root, title }) => {
    const entries = await window.__mockHandlers?.list_document_files({ path: root })
    return entries?.find((entry: { path: string; filename: string; title: string }) =>
      entry.title === title || entry.filename === title) ?? null
  }, { root, title })
  const entry = await handle.jsonValue()
  if (!entry) throw new Error(`Fixture document is not indexed: ${title}`)
  return entry.path
}

export async function revealFixtureDocument(page: Page, root: string, title: string) {
  const filePath = await fixtureDocumentPath(page, root, title)
  const folders = path.relative(root, filePath).split(path.sep).slice(0, -1)
  for (let index = 0; index < folders.length; index += 1) {
    const folder = folders.slice(0, index + 1).join('/')
    const row = page.getByRole('treeitem').filter({ has: page.getByTestId(`folder-row:${folder}`) })
    const expand = row.getByRole('button', { name: `Expand ${folders[index]}`, exact: true })
    if (await expand.isVisible()) await expand.click()
  }
  const button = page.getByRole('button', { name: path.basename(filePath), exact: true })
  await expect(button).toBeVisible()
  return button
}

export async function openFixtureDocument(page: Page, root: string, title: string): Promise<void> {
  const button = await revealFixtureDocument(page, root, title)
  await button.click()
  await expect(page.getByRole('tab', { selected: true })).toContainText(await button.innerText())
}

export async function reloadFixtureDocuments(page: Page): Promise<void> {
  await page.evaluate(() => {
    const dispatch = window.__inkTest?.dispatchBrowserMenuCommand
    if (!dispatch) throw new Error('Browser menu command dispatcher is missing')
    dispatch('folder-reload')
  })
  await expect(page.getByText(/Folder reloaded \(\d+ entr(?:y|ies)\)/).last()).toBeVisible()
}
