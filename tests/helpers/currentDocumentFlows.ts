import path from 'node:path'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from './fixtureDocumentRoot'

export { removeFixtureDocumentRootCopy }

export async function openDocumentFixture(page: Page): Promise<string> {
  const directory = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, directory)
    return directory
  } catch (error) {
    removeFixtureDocumentRootCopy(directory)
    throw error
  }
}

export async function createPlainDocument(page: Page): Promise<string> {
  await page.locator('.document-tabs').getByRole('button', { name: 'New document', exact: true }).click()
  const tab = page.getByRole('tab', { selected: true })
  const filename = (await tab.innerText()).trim()
  expect(filename).toMatch(/^untitled-document-\d+(?:-\d+)?\.md$/)
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeFocused()
  return filename
}

export async function readDocumentSource(request: APIRequestContext, directory: string, filename: string): Promise<string> {
  const response = await request.get('/api/documents/content', { params: { path: path.join(directory, filename) } })
  expect(response.ok()).toBe(true)
  return (await response.json()).content
}

export async function writeDocumentSource(request: APIRequestContext, directory: string, filename: string, content: string): Promise<void> {
  const response = await request.post('/api/documents/save', { data: { path: path.join(directory, filename), content } })
  expect(response.ok()).toBe(true)
}

export async function renameActiveDocument(page: Page, filename: string): Promise<void> {
  await page.getByRole('button', { name: 'Document actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
  await page.getByRole('textbox', { name: 'Filename', exact: true }).fill(filename)
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('tab', { name: `${filename}.md`, exact: true })).toBeVisible()
}
