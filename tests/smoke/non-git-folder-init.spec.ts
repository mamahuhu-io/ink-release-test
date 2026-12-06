import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'

test('opens a non-git folder and initializes Git later from the keyboard @smoke', async ({ page }) => {
  const tempDocumentRoot = createFixtureDocumentRootCopy()

  try {
    await openFixtureDocumentRoot(page, tempDocumentRoot, { isGitRepo: false, expectedReadyTitle: 'project' })

    await expect(page.locator('.app__sidebar')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Enable Git for this folder?' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Enable Git for this folder?' })).not.toBeVisible()
    await expect(page.getByTestId('status-missing-git')).toContainText('Git disabled')
    await expect(page.getByRole('button', { name: 'project', exact: true })).toBeVisible()

    await openCommandPalette(page)
    await executeCommand(page, 'Initialize Git')

    await expect(page.getByRole('heading', { name: 'Enable Git for this folder?' })).toBeVisible()
    await page.getByRole('button', { name: 'Initialize Git' }).focus()
    await page.keyboard.press('Enter')

    await expect(page.getByRole('heading', { name: 'Enable Git for this folder?' })).not.toBeVisible()
    await expect(page.getByTestId('status-missing-git')).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Current branch: main' })).toBeVisible()
  } finally {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  }
})
