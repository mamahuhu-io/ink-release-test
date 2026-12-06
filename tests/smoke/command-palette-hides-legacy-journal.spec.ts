import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { test, expect } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { openCommandPalette } from './helpers'

let tempDocumentRoot: string

function seedExplicitJournalTypeDocuments(documentRootPath: string): void {
  const fixtureFiles = new FixtureDocumentFiles(documentRootPath)
  fixtureFiles.write(fixtureFiles.resolvePath('journal.md'), `---
type: Type
order: 12
icon: book-bookmark
color: yellow
---

# Journal
`)

  fixtureFiles.write(fixtureFiles.resolvePath('daily-log.md'), `---
title: Daily Log
type: Journal
---

# Daily Log
`)
}

test.describe('explicit Journal type stays visible across navigation surfaces', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
    seedExplicitJournalTypeDocuments(tempDocumentRoot)
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('explicit Journal type appears in the sidebar and command palette', async ({ page }) => {
    await openFixtureDocumentRoot(page, tempDocumentRoot)

    await expect(page.locator('nav').getByText('Journals', { exact: true })).toBeVisible()

    await openCommandPalette(page)
    await page.locator('input[placeholder="Type a command..."]').fill('journal')

    await expect(page.getByText('List Journals', { exact: true })).toBeVisible()
    await expect(page.getByText('New Journal', { exact: true })).toBeVisible()
  })
})
