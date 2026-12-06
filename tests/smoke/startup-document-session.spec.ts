import path from 'node:path'
import { URL } from 'node:url'
import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke startup restores the active document before reading background tabs', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const active = path.join(folder, 'active.md')
  const background = path.join(folder, 'background.md')
  try {
    const writeActive = await request.post('/api/documents/save', { data: { path: active, content: '# Active document\n\nReady to edit.\n' } })
    expect(writeActive.ok()).toBe(true)
    const writeBackground = await request.post('/api/documents/save', { data: { path: background, content: '# Background\n\nOriginal disk content.\n' } })
    expect(writeBackground.ok()).toBe(true)
    await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'alpha-project.md' })
    await page.addInitScript(({ folder, active, background }) => {
      globalThis.localStorage.setItem(`markdown-editor:tabs:${folder}`, JSON.stringify({ paths: [background, active], active }))
    }, { folder, active, background })
    let backgroundReads = 0
    await page.route('**/api/documents/content?*', async route => {
      if (new URL(route.request().url()).searchParams.get('path') === background) backgroundReads++
      await route.continue()
    })
    await page.reload()
    const editor = page.locator('.bn-editor[contenteditable="true"]')
    await expect(page.getByRole('tab', { name: 'active.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(editor).toContainText('Ready to edit.')
    await expect(page.getByRole('tab')).toHaveCount(2)
    expect(backgroundReads).toBe(0)
    const update = await request.post('/api/documents/save', { data: { path: background, content: '# Background\n\nChanged while tab was deferred.\n' } })
    expect(update.ok()).toBe(true)
    await page.getByRole('tab', { name: 'background.md', exact: true }).click()
    await expect(editor).toContainText('Changed while tab was deferred.')
    await page.getByRole('button', { name: 'Close tab background.md', exact: true }).click()
    await expect(editor).toContainText('Ready to edit.')
    const activeContent = await request.get('/api/documents/content', { params: { path: active } })
    expect(await activeContent.json()).toEqual({ content: '# Active document\n\nReady to edit.\n' })
    const backgroundContent = await request.get('/api/documents/content', { params: { path: background } })
    expect((await backgroundContent.json()).content).toContain('Changed while tab was deferred.')
  } finally {
    await page.close()
    removeFixtureDocumentRootCopy(folder)
  }
})


test('@smoke startup keeps folder search usable while the first listing is pending', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  let releaseListing = () => {}
  const listingReady = new Promise<void>(resolve => { releaseListing = resolve })
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'alpha-project.md' })
    await page.route('**/api/documents/list**', async route => {
      await listingReady
      await route.continue()
    })
    await page.reload()
    const sidebar = page.locator('aside')
    const search = sidebar.getByRole('textbox', { name: 'Search files', exact: true })
    await expect(search).toBeVisible()
    await expect(page.getByTestId('startup-shell-fallback')).toHaveCount(0)
    await search.fill('alpha-project')
    await expect(sidebar.getByRole('status')).toHaveText('Loading…')
    await expect(sidebar.getByRole('status')).toBeVisible()
    releaseListing()
    await expect(search).toHaveValue('alpha-project')
    await sidebar.getByRole('button', { name: 'alpha-project.md', exact: true }).click()
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeVisible()
    await expect(sidebar.getByRole('status')).toHaveCount(0)
  } finally {
    releaseListing()
    await page.close()
    removeFixtureDocumentRootCopy(folder)
  }
})

for (const theme of ['light', 'dark']) {
  test(`startup paints a quiet ${theme} surface before React loads`, async ({ page }) => {
    let appModuleRequested = false
    await page.addInitScript(theme => globalThis.localStorage.setItem('ink:theme', theme), theme)
    // Include Vite's HMR timestamp. An empty entrypoint keeps React unmounted
    // while allowing DOMContentLoaded/fonts to settle for a deterministic capture.
    await page.route('**/src/main.tsx*', async route => {
      appModuleRequested = true
      await route.fulfill({ contentType: 'application/javascript', body: '' })
    })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    expect(appModuleRequested).toBe(true)
    const shell = page.getByTestId('startup-shell-fallback')
    await expect(shell).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(shell.locator('img')).toBeVisible()
    await shell.locator('img').evaluate(image => (image as HTMLImageElement).decode())
    expect(await shell.locator('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await expect(shell.locator('[class*="__editor"], [class*="__list"]')).toHaveCount(0)
    await page.screenshot({ path: `test-results/startup-quiet-${theme}.png` })
  })
}
