import { test, expect } from '@playwright/test'
import { openCommandPalette, findCommand } from './helpers'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let documentRoot: string

test.describe('Cache invalidation on document folder open', () => {
  test.beforeEach(async ({ page }) => {
    documentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRoot(page, documentRoot, { expectedReadyTitle: 'alpha-project.md' })
  })
  test.afterEach(() => removeFixtureDocumentRootCopy(documentRoot))

  test('document folder renders its indexed files without duplicate entries', async ({
    page,
  }) => {
    // Cache pruning correctness is verified by Rust unit tests (prune_stale_entries).
    // This case verifies the current file tree renders the owned fixture.
    const tree = page.getByRole('tree')
    await expect(tree).toBeVisible({ timeout: 5_000 })
    await expect(tree.getByRole('button', { name: 'alpha-project.md', exact: true })).toHaveCount(1)
  })

  test('Reload Folder command is available in command palette', async ({
    page,
  }) => {
    await openCommandPalette(page)
    const found = await findCommand(page, 'Reload Folder')
    expect(found).toBe(true)
  })
})
