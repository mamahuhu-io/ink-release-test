import path from 'node:path'
import { expect, test } from '@playwright/test'
import { installFixtureDesktopBridgeInBrowser } from '../helpers/fixtureDesktopBridge'
import { initializeFixtureDocuments } from '../helpers/fixtureDocumentInit'
import { createFixtureDocumentRootCopy, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke standalone document opens and saves without selecting a folder', async ({ page, request }) => {
  const directory = createFixtureDocumentRootCopy()
  const file = path.join(directory, 'standalone.md')
  await request.post('/api/documents/save', { data: { path: file, content: '# Standalone\n\nOriginal body.\n' } })
  try {
    await page.addInitScript(({ file }) => {
      window.sessionStorage.setItem('standalone-picker', file)
    }, { file })
    await page.addInitScript(initializeFixtureDocuments, {
      dismissedKey: 'ink:claude-code-onboarding-dismissed', fixtureFolders: [],
      fixtureInstalledAiAgents: [], initialIsGitRepo: false, resolvedDocumentRootPath: '',
    })
    await page.goto('/')
    await page.waitForFunction(() => Boolean(window.__mockHandlers))
    await page.evaluate(installFixtureDesktopBridgeInBrowser)
    await page.evaluate(() => {
      const handlers = window.__mockHandlers
      if (!handlers) throw new Error('Fixture handlers unavailable')
      handlers['plugin:dialog|open'] = () => sessionStorage.getItem('standalone-picker')
    })
    await page.getByRole('button', { name: 'Open file…', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'standalone.md', exact: true })).toBeVisible()
    const editor = page.getByRole('application', { name: 'Rich text editor' }).getByRole('textbox')
    await expect(editor).toContainText('Original body.')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('Standalone save probe.')
    await page.getByRole('button', { name: 'Close tab standalone.md', exact: true }).click()
    await expect.poll(() => request.get('/api/documents/content', { params: { path: file } })
      .then(response => response.json()).then(result => result.content)).toContain('Standalone save probe.')
    const locations = await page.evaluate(() => window.__mockHandlers?.load_document_locations?.())
    expect(locations?.selected_root).toBeNull()
  } finally {
    removeFixtureDocumentRootCopy(directory)
  }
})
