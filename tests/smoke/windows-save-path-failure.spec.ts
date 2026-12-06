import { test, expect, type Page } from '@playwright/test'
import { sendShortcut } from './helpers'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'

const RAW_EDITOR = '.cm-content'
let tempDocumentRoot: string

type MockHandler = (args?: Record<string, unknown>) => unknown

interface CodeMirrorContentElement extends Element {
  cmTile?: {
    view?: {
      focus: () => void
      dispatch: (transaction: { changes: { from: number; insert: string; to: number } }) => void
      state: { doc: { length: number; toString: () => string } }
    }
  }
}

async function openFirstNote(page: Page) {
  await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
  await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
}

async function setRawEditorContent(page: Page, content: string) {
  await page.evaluate((nextContent) => {
    const el = document.querySelector('.cm-content') as CodeMirrorContentElement | null
    if (!el) throw new Error('CodeMirror content element is missing')
    const view = el.cmTile?.view
    if (!view) throw new Error('CodeMirror view is missing')
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: nextContent },
    })
    view.focus()
  }, content)
}

async function openRawMode(page: Page) {
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.locator(RAW_EDITOR)).toBeVisible({ timeout: 5_000 })
}

async function installFailOnceSaveMock(page: Page) {
  await page.waitForFunction(() => Boolean(window.__mockHandlers?.save_document_source))
  await page.evaluate(() => {
    const handlers = window.__mockHandlers as Record<string, MockHandler>
    const originalSaveNoteContent = handlers.save_document_source
    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      get: () => handlers,
      set: (nextHandlers) => Object.assign(handlers, nextHandlers),
    })
    let shouldFail = true
    window.__inkTest = {
      ...window.__inkTest,
      saveAttempts: [],
    }
    handlers.save_document_source = (args?: Record<string, unknown>) => {
      window.__inkTest?.saveAttempts?.push(args)
      if (shouldFail) {
        shouldFail = false
        throw new Error('The filename, directory name, or volume label syntax is incorrect. (os error 123)')
      }
      return originalSaveNoteContent?.(args)
    }
  })
}

test.afterEach(() => removeFixtureDocumentRootCopy(tempDocumentRoot))

test('failed Windows path saves show a recoverable toast and retry the draft', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => { pageErrors.push(err.message) })
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
  await openFirstNote(page)
  await openRawMode(page)
  await installFailOnceSaveMock(page)
  await setRawEditorContent(page, '# Retryable Windows Save\n\nDraft that must survive failure')
  await page.waitForTimeout(550)

  await sendShortcut(page, 's', ['Control'])
  await expect(page.locator('.fixed.bottom-8')).toContainText('document path is invalid on this platform', { timeout: 5_000 })
  expect(pageErrors.filter((message) => message.includes('os error 123'))).toHaveLength(0)

  await sendShortcut(page, 's', ['Control'])
  await expect(page.locator('.fixed.bottom-8')).toContainText('Saved', { timeout: 5_000 })

  const saveAttempts = await page.evaluate(() => window.__inkTest?.saveAttempts ?? [])
  expect(saveAttempts).toHaveLength(2)
  expect(saveAttempts[1]).toEqual(expect.objectContaining({
    content: '# Retryable Windows Save\n\nDraft that must survive failure',
  }))
})
