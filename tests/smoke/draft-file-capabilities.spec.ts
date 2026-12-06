import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { installFixtureDesktopBridgeInBrowser } from '../helpers/fixtureDesktopBridge'
import { initializeFixtureDocuments } from '../helpers/fixtureDocumentInit'
import { triggerMenuCommand } from './testBridge'

test('@smoke transferring an unedited saved draft preserves exact source after navigation', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const target = `${folder}/exact-source.md`
  const source = '# Exact source\n\nKeep the original final byte.'
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText(source)
    page.once('dialog', dialog => dialog.accept(target))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('tab', { name: 'exact-source.md', exact: true })).toBeVisible()
    expect(readFileSync(target, 'utf8')).toBe(source)
    await triggerMenuCommand(page, 'file-rename')
    await expect(page.getByRole('textbox', { name: 'Filename', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).toContainText('Keep the original final byte.')
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    expect(readFileSync(target, 'utf8')).toBe(source)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('@smoke pathless commands and saved file transfer preserve the correct document', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const target = `${folder}/managed.md`
  const copy = `${folder}/managed-copy.md`
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await expect(page.getByRole('button', { name: 'Open the raw editor', exact: true })).toBeVisible()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText('# File capabilities\n\nPreserve the correct writer.')
    await expect(page.getByRole('status', { exact: true }).filter({ hasText: 'Unsaved changes' })).toBeVisible()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).toContainText('Preserve the correct writer.')
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await expect(page.locator('.cm-content:visible')).toContainText('Preserve the correct writer.')
    await triggerMenuCommand(page, 'file-reveal')
    await expect(page.locator('.cm-content:visible')).toContainText('Preserve the correct writer.')
    page.once('dialog', dialog => dialog.accept(target))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('tab', { name: 'managed.md', exact: true })).toBeVisible()
    page.once('dialog', dialog => dialog.accept(copy))
    await triggerMenuCommand(page, 'file-save-as')
    await expect(page.getByRole('tab', { name: 'managed-copy.md', exact: true })).toBeVisible()
    for (const path of [target, copy]) {
      const response = await request.get('/api/documents/content', { params: { path } })
      expect((await response.json()).content).toContain('Preserve the correct writer.')
    }
    await expect(page.locator('[data-testid^="draft-editor-"]')).toHaveCount(0)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('@smoke legacy untitled Markdown remains a regular file with its source intact', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const path = `${folder}/untitled.md`
  const source = '---\ncustom: preserve\n---\n#   Existing untitled\n\nOriginal spacing.\n'
  writeFileSync(path, source)
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.getByRole('button', { name: 'untitled.md', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'untitled.md', exact: true })).toBeVisible()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await expect(page.locator('.cm-content:visible')).toContainText('custom: preserve')
    await triggerMenuCommand(page, 'file-save')
    await expect(page.locator('[data-testid^="draft-editor-"]')).toHaveCount(0)
    expect(readFileSync(path, 'utf8')).toBe(source)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

for (const action of ['rename', 'delete'] as const) {
  test(`@smoke ${action} transfers a saved managed document before mutating its file`, async ({ page }) => {
    const folder = createFixtureDocumentRootCopy()
    const target = join(folder, `managed-${action}.md`)
    try {
      await openFixtureDocumentRootDesktopHarness(page, folder)
      await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
      await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
      await page.locator('.cm-content:visible').click()
      await page.keyboard.insertText('# Managed mutation\n\nKeep this source.')
      page.once('dialog', dialog => dialog.accept(target))
      await triggerMenuCommand(page, 'file-save')
      await expect(page.getByRole('tab', { name: `managed-${action}.md`, exact: true })).toBeVisible()
      await page.evaluate(path => localStorage.setItem('markdown-editor:tabs:standalone', JSON.stringify({ paths: [path], active: path })), target)
      await triggerMenuCommand(page, action === 'rename' ? 'file-rename' : 'document-delete')
      if (action === 'rename') {
        await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('renamed-managed')
        await page.getByRole('button', { name: 'Rename', exact: true }).click()
        await expect(page.getByRole('tab', { name: 'renamed-managed.md', exact: true })).toBeVisible()
        const renamedPath = join(folder, 'renamed-managed.md')
        expect(readFileSync(renamedPath, 'utf8')).toContain('Keep this source.')
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('markdown-editor:tabs:standalone') ?? '{}')))
          .toEqual({ paths: [renamedPath], active: renamedPath })
      } else await page.getByTestId('confirm-delete-btn').click()
      await expect.poll(() => existsSync(target)).toBe(false)
      await expect(page.locator('[data-testid^="draft-editor-"]')).toHaveCount(0)
    } finally { removeFixtureDocumentRootCopy(folder) }
  })
}

test('@smoke file transfer refreshes a replacement target that was already open', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const target = `${folder}/already-open.md`
  writeFileSync(target, '# Original file\n\nOriginal old body.\n')
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.getByRole('button', { name: 'already-open.md', exact: true }).click()
    await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).toContainText('Original old body.')
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText('# Replacement\n\nNew replacement body.')
    page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? target : undefined))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('status').filter({ hasText: target })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'already-open.md', exact: true })).toHaveCount(1)
    await triggerMenuCommand(page, 'file-rename')
    await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('renamed-replacement')
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'renamed-replacement.md', exact: true })).toBeVisible()
    await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).toContainText('New replacement body.')
    expect(readFileSync(`${folder}/renamed-replacement.md`, 'utf8')).toContain('New replacement body.')
  } finally { removeFixtureDocumentRootCopy(folder) }
})


test('@smoke first save without a folder keeps file commands visible after writer transfer', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const path = `${folder}/standalone-draft.md`
  try {
    await page.addInitScript(initializeFixtureDocuments, {
      dismissedKey: 'ink:claude-code-onboarding-dismissed', fixtureFolders: [],
      fixtureInstalledAiAgents: [], initialIsGitRepo: false, resolvedDocumentRootPath: '',
    })
    await page.goto('/')
    await page.waitForFunction(() => Boolean(window.__mockHandlers))
    await page.evaluate(installFixtureDesktopBridgeInBrowser)
    await expect(page.getByText('Welcome to Ink', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'New document', exact: true }).click()
    await triggerMenuCommand(page, 'file-new-document')
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText('# Standalone draft\n\nPreserve standalone content.')
    page.once('dialog', dialog => dialog.accept(path))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('tab', { name: 'standalone-draft.md', exact: true })).toBeVisible()
    await triggerMenuCommand(page, 'file-rename')
    await expect(page.getByRole('textbox', { name: 'Filename', exact: true })).toBeVisible()
    await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('standalone-renamed')
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'standalone-renamed.md', exact: true })).toBeVisible()
    expect(readFileSync(`${folder}/standalone-renamed.md`, 'utf8')).toContain('Preserve standalone content.')
    await expect(page.getByText('Welcome to Ink', { exact: true })).toHaveCount(0)
    const locations = await page.evaluate(() => window.__mockHandlers?.load_document_locations?.())
    expect(locations?.selected_root).toBeNull()
  } finally { removeFixtureDocumentRootCopy(folder) }
})
