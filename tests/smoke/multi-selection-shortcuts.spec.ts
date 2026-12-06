import { expect, test } from '@playwright/test'
import path from 'node:path'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { readDocumentSource, writeDocumentSource } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('current Changes selection deletes only selected documents after confirmation', async ({ page, request }) => {
  directory = createFixtureDocumentRootCopy()
  const content = '---\r\n_organized: false\r\nOwner: "[[Note B]]"\r\n---\r\n# Retained source\r\n'
  for (const name of ['first.md', 'second.md', 'unselected.md']) await writeDocumentSource(request, directory, name, content)
  await openFixtureDocumentRootDesktopHarness(page, directory, {
    modifiedFiles: ['first.md', 'second.md'].map(relativePath => ({ path: path.join(directory, relativePath), relativePath, status: 'untracked' })),
  })
  await page.getByRole('button', { name: 'Changes', exact: true }).first().click()
  const list = page.getByTestId('document-list-container')
  await expect(list).toBeVisible()
  const rows = list.getByRole('option')
  await rows.first().click()
  await rows.last().click({ modifiers: ['Shift'] })
  await expect(page.getByTestId('bulk-action-bar')).toBeVisible()
  await page.getByTestId('bulk-delete-btn').click()
  const dialog = page.getByTestId('confirm-delete-dialog')
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId('confirm-delete-btn')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).not.toBeVisible()
  for (const name of ['first.md', 'second.md']) {
    await expect.poll(() => new FixtureDocumentFiles(directory).exists(path.join(directory, name))).toBe(false)
  }
  expect(await readDocumentSource(request, directory, 'unselected.md')).toBe(content)
})
