import path from 'node:path'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { test, expect, type Route } from '@playwright/test'
import { triggerMenuCommand } from './testBridge'
import type { DocumentLocations } from '../../src/utils/documentLocationsStore'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { fixtureDocumentPath, revealFixtureDocument } from '../helpers/fixtureDocumentNavigation'

test('@smoke removing the last recent folder retains drafts and allows saving elsewhere', async ({ page }) => {
  const root = createFixtureDocumentRootCopy()
  const destination = createFixtureDocumentRootCopy()
  const source = '# Folder removal draft\n\nKeep this exact source.'
  try {
    await openFixtureDocumentRootDesktopHarness(page, root)
    const originalFiles = new Map(readdirSync(root, { recursive: true }).filter(name => name.toString().endsWith('.md'))
      .map(name => [path.join(root, name.toString()), readFileSync(path.join(root, name.toString()), 'utf8')]))
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText(source)
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)
    await triggerMenuCommand(page, 'view-command-palette')
    const palette = page.locator('[data-command-palette="true"]')
    await palette.getByPlaceholder('Type a command...').fill('Remove Folder from Recent List')
    const remove = palette.getByRole('button').filter({ has: page.getByText('Remove Folder from Recent List', { exact: true }) })
    await expect(remove).toBeEnabled()
    await remove.click()
    await expect(page.getByTestId('status-folder-trigger')).toHaveText('')
    await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(source.split('\n'))
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)).toBe(id)
    expect(await page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({ selected_root: null, recent_folders: [] })
    expect(existsSync(root)).toBe(true)
    for (const [file, original] of originalFiles) expect(readFileSync(file, 'utf8')).toBe(original)
    expect(readdirSync(root, { recursive: true }).filter(name => name.toString().endsWith('.md'))
      .map(name => path.join(root, name.toString())).sort()).toEqual([...originalFiles.keys()].sort())
    await Promise.all([
      page.waitForEvent('dialog').then(dialog => dialog.dismiss()),
      page.getByRole('button', { name: 'Save', exact: true }).click(),
    ])
    await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(source.split('\n'))
    const target = path.join(destination, 'saved-after-removal.md')
    await Promise.all([
      page.waitForEvent('dialog').then(dialog => dialog.accept(target)),
      triggerMenuCommand(page, 'file-save'),
    ])
    await expect(page.getByRole('tab', { name: 'saved-after-removal.md', exact: true })).toBeVisible()
    expect(readFileSync(target, 'utf8')).toBe(source)
    expect(await page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({ selected_root: null, recent_folders: [] })
  } finally { removeFixtureDocumentRootCopy(root); removeFixtureDocumentRootCopy(destination) }
})

test('@smoke folder removal flushes an open file without selecting another recent folder', async ({ page }) => {
  const root = createFixtureDocumentRootCopy()
  const other = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, root)
    const target = await fixtureDocumentPath(page, root, 'Alpha Project')
    const updated = `${readFileSync(target, 'utf8')}\n\nSaved before removing the folder.`
    await (await revealFixtureDocument(page, root, 'Alpha Project')).click()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await page.locator('.cm-content:visible').click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(updated)
    await page.evaluate(async ({ root, other }) => {
      await window.__mockHandlers?.save_document_locations({ locations: {
        selected_root: root, recent_folders: [{ path: root, label: 'Current' }, { path: other, label: 'Other' }, { path: `${other}/attachments`, label: 'Attachments' }],
      } })
      window.dispatchEvent(new Event('ink:document-locations-changed'))
    }, { root, other })
    await expect(page.getByTestId('status-folder-trigger')).toHaveText('Current')
    await triggerMenuCommand(page, 'folder-remove')
    await expect.poll(() => page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({
      selected_root: null, recent_folders: [{ path: other, label: 'Other' }, { path: `${other}/attachments`, label: 'Attachments' }],
    })
    expect(readFileSync(target, 'utf8')).toBe(updated)
    expect(existsSync(root)).toBe(true)
    await expect(page.getByRole('tab', { name: path.basename(target), exact: true })).toHaveCount(0)
    await page.getByTestId('welcome-screen').getByRole('button', { name: 'New document', exact: true }).click()
    await triggerMenuCommand(page, 'view-command-palette')
    const palette = page.locator('[data-command-palette="true"]')
    await palette.getByPlaceholder('Type a command...').fill('Remove Folder from Recent List')
    await expect(palette.getByText('Remove Folder from Recent List', { exact: true })).toHaveCount(0)
  } finally { removeFixtureDocumentRootCopy(root); removeFixtureDocumentRootCopy(other) }
})

test('@smoke failed file saving prevents removing its selected folder', async ({ page }) => {
  const root = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, root)
    const target = await fixtureDocumentPath(page, root, 'Alpha Project')
    const original = readFileSync(target, 'utf8')
    const pending = `${original}\n\nKeep pending edits after a failed removal.`
    let failedSaves = 0
    await page.route('**/api/documents/save', route => {
      if (route.request().postDataJSON().path !== target) return route.continue()
      failedSaves += 1
      return route.fulfill({ status: 503, json: { error: 'Removal test write failed' } })
    })
    await (await revealFixtureDocument(page, root, 'Alpha Project')).click()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await page.locator('.cm-content:visible').click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(pending)
    await triggerMenuCommand(page, 'folder-remove')
    await expect.poll(() => failedSaves).toBeGreaterThan(0)
    await expect(page.getByText(/Removal test write failed/)).toBeVisible()
    expect(await page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({ selected_root: root })
    await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(pending.split('\n'))
    expect(readFileSync(target, 'utf8')).toBe(original)
    expect(existsSync(root)).toBe(true)
  } finally { removeFixtureDocumentRootCopy(root) }
})

test('@smoke opens only an explicitly selected recent folder and restores its files after a round trip', async ({ page }) => {
  const folder = path.resolve('demo-documents')
  await page.addInitScript((root: string) => {
    const saved = localStorage.getItem('ink-test:document-locations')
    let locations: DocumentLocations = saved ? JSON.parse(saved) : {
      recent_folders: [{ path: root, label: 'Documents' }, { path: `${root}/attachments`, label: 'Attachments' }], selected_root: null,
    }
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    window.__mockHandlers = {
      ...window.__mockHandlers,
      get_settings: () => ({ telemetry_consent: false, ai_enabled: false, ui_language: 'en' }),
      load_document_locations: () => structuredClone(locations),
      save_document_locations: (args: { locations: DocumentLocations }) => {
        locations = structuredClone(args.locations)
        localStorage.setItem('ink-test:document-locations', JSON.stringify(locations))
        return structuredClone(locations)
      },
      check_document_root_exists: () => true,
    }
  }, folder)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await expect(page.getByTestId('status-folder-trigger')).toHaveCount(0)
  page.once('dialog', dialog => { void dialog.accept(folder) })
  await page.getByRole('button', { name: 'Open folder', exact: true }).click()
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('Documents')
  const savedDocument = page.getByRole('button', { name: '24q4.md', exact: true })
  await expect(savedDocument).toBeVisible()
  await page.getByTestId('status-folder-trigger').click()
  await page.getByRole('button', { name: 'Attachments', exact: true }).click()
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('Attachments')
  await expect(savedDocument).toHaveCount(0)
  await page.getByTestId('status-folder-trigger').click()
  await page.getByRole('button', { name: 'Documents', exact: true }).click()
  await expect(savedDocument).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('welcome-screen')).toHaveCount(0)
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('Documents')
  await expect(savedDocument).toBeVisible()
})

for (const key of ['native.error.noDocumentFolder', 'native.error.documentFolderUnavailable']) {
  test(`@smoke recovers from current native root packet ${key} without retrying file reads`, async ({ page }) => {
    const root = createFixtureDocumentRootCopy()
    try {
      await openFixtureDocumentRootDesktopHarness(page, root)
      const target = await fixtureDocumentPath(page, root, 'Alpha Project')
      const file = await revealFixtureDocument(page, root, 'Alpha Project')
      let failedReads = 0
      await page.route('**/api/documents/content?*', route => {
        if (new URL(route.request().url()).searchParams.get('path') !== target) return route.continue()
        failedReads += 1
        return route.fulfill({ status: 503, json: { error: `ink:i18n-error:${JSON.stringify({ key })}` } })
      })
      await file.click()
      const recovery = page.getByTestId('welcome-screen')
      await expect(recovery).toBeVisible()
      await expect(recovery).toContainText(root)
      expect(failedReads).toBe(1)
    } finally {
      removeFixtureDocumentRootCopy(root)
    }
  })
}


test('@smoke recovers an active unsaved draft without saving its original during recovery or later navigation', async ({ page, request }) => {
  const root = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, root)
    const target = await fixtureDocumentPath(page, root, 'Alpha Project')
    const read = async (filePath: string) => {
      const response = await request.get('/api/documents/content', { params: { path: filePath } })
      expect(response.ok()).toBe(true)
      return (await response.json()).content as string
    }
    const baseline = await read(target)
    const pending = '# Pending recovery\n\nA draft kept after a failed save.\n'
    let failedSaves = 0
    const failedSaveRoute = async (route: Route) => {
      if (route.request().postDataJSON().path !== target) return route.continue()
      failedSaves += 1
      return route.fulfill({ status: 503, json: { error: 'Temporary document save failure' } })
    }
    await page.route('**/api/documents/save', failedSaveRoute)
    await (await revealFixtureDocument(page, root, 'Alpha Project')).click()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await expect(page.locator('.cm-line')).toHaveText(baseline.split('\n'))
    const editor = page.locator('.cm-content')
    await editor.click()
    await expect(editor).toBeFocused()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(pending)
    await expect(page.locator('.cm-line')).toHaveText(pending.split('\n'))
    await expect.poll(() => failedSaves).toBeGreaterThan(0)
    const restore = await page.evaluateHandle(() => {
      const handlers = window.__mockHandlers
      if (!handlers) throw new Error('Fixture handlers unavailable')
      const descriptor = Object.getOwnPropertyDescriptor(window, '__mockHandlers')
      if (!descriptor) throw new Error('Fixture handler descriptor unavailable')
      Object.defineProperty(window, '__mockHandlers', { configurable: true, value: {
        ...handlers,
        check_document_root_exists: () => false,
        list_document_files: () => Promise.reject(new Error('Document root unavailable')),
        refresh_document_index: () => Promise.reject(new Error('Document root unavailable')),
      } })
      return () => Object.defineProperty(window, '__mockHandlers', descriptor)
    })
    await page.evaluate(() => {
      const dispatch = window.__inkTest?.dispatchBrowserMenuCommand
      if (!dispatch) throw new Error('Desktop command dispatcher unavailable')
      dispatch('folder-reload')
    })
    await expect(page.getByTestId('welcome-screen')).toBeVisible()
    await restore.evaluate(restoreHandlers => { restoreHandlers() })
    await page.evaluate(() => {
      const dispatch = window.__inkTest?.dispatchBrowserMenuCommand
      if (!dispatch) throw new Error('Desktop command dispatcher unavailable')
      dispatch('folder-reload')
    })
    const recover = page.getByRole('button', { name: 'Recover copies', exact: true })
    await expect(recover).toBeVisible()
    await page.unroute('**/api/documents/save', failedSaveRoute)
    let laterOriginalWrites = 0
    page.on('request', request => {
      if (request.url().endsWith('/api/documents/save') && request.postDataJSON().path === target) laterOriginalWrites += 1
    })
    await recover.click()
    const copy = page.getByRole('tab', { name: /alpha-project-recovered-/ })
    await expect(copy).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.cm-line')).toHaveText(pending.split('\n'))
    expect(await read(target)).toBe(baseline)
    await page.keyboard.press('ControlOrMeta+s')
    await (await revealFixtureDocument(page, root, 'Note B')).click()
    expect(await read(target)).toBe(baseline)
    expect(laterOriginalWrites).toBe(0)
    const filename = (await copy.innerText()).trim()
    expect(await read(path.join(root, 'project', filename))).toBe(pending)
  } finally {
    removeFixtureDocumentRootCopy(root)
  }
})
