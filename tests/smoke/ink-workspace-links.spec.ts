import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let folder: string
let fixtureFiles: FixtureDocumentFiles

test.beforeEach(() => {
  folder = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(folder)
  for (const name of ['projects', 'archive']) fixtureFiles.createDirectory(fixtureFiles.resolvePath(name))
  fixtureFiles.write(fixtureFiles.resolvePath('source.md'), '# Source\n\n[[projects/topic|Open project topic]]\n')
  fixtureFiles.write(fixtureFiles.resolvePath('projects/topic.md'), '# Project topic\n\nCorrect project body.\n')
  fixtureFiles.write(fixtureFiles.resolvePath('archive/topic.md'), '# Archived topic\n\nOther archived body.\n')
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('@smoke follows a nested wikilink inside an arbitrarily named folder', async ({ page }) => {
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'source.md' })
  await page.getByRole('button', { name: 'source.md', exact: true }).click()
  const link = page.locator('.bn-editor .wikilink').filter({ hasText: 'Open project topic' })
  await expect(link).toBeVisible()
  await link.click({ modifiers: ['Meta'] })
  await expect(page.locator('.bn-editor')).toContainText('Correct project body.')
  await expect(page.locator('.bn-editor')).not.toContainText('Other archived body.')
})
