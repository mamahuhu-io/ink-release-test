import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'path'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const RAW_EDITOR = '[data-testid="raw-editor-codemirror"]'
let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles
let alphaPath: string
let newerPath: string

interface CodeMirrorContentElement extends Element {
  cmTile?: {
    view?: {
      dispatch: (transaction: { changes: { from: number; insert: string; to: number } }) => void
      state: { doc: { length: number; toString: () => string } }
    }
  }
}

async function getRawEditorContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.cm-content') as CodeMirrorContentElement | null
    if (!el) return ''
    const view = el.cmTile?.view
    if (view) return view.state.doc.toString() as string
    return el.textContent ?? ''
  })
}

async function setRawEditorContent(page: Page, content: string) {
  await page.evaluate((nextContent) => {
    const el = document.querySelector('.cm-content') as CodeMirrorContentElement | null
    if (!el) {
      throw new Error('CodeMirror content element is missing')
    }
    const view = el.cmTile?.view
    if (!view) {
      throw new Error('CodeMirror view is missing')
    }
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: nextContent },
    })
  }, content)
}

async function installSaveTracker(page: Page) {
  await page.evaluate(() => {
    const internals = window.__TAURI_INTERNALS__
    if (!internals || typeof internals.invoke !== 'function') {
      throw new Error('Tauri invoke bridge is missing')
    }

    if (window.__inkTest?.getTrackedSaveCount) {
      window.__inkTest.resetTrackedSaveCount?.()
      return
    }

    let trackedSaveCount = 0
    const originalInvoke = internals.invoke.bind(internals)

    internals.invoke = async (command: string, args?: Record<string, unknown>) => {
      if (command === 'save_document_source') {
        trackedSaveCount += 1
      }
      return originalInvoke(command, args)
    }

    window.__inkTest = {
      ...window.__inkTest,
      getTrackedSaveCount: () => trackedSaveCount,
      resetTrackedSaveCount: () => {
        trackedSaveCount = 0
      },
    }
  })
}

async function trackedSaveCount(page: Page): Promise<number> {
  return page.evaluate(() => window.__inkTest?.getTrackedSaveCount?.() ?? 0)
}

async function resetTrackedSaveCount(page: Page) {
  await page.evaluate(() => {
    window.__inkTest?.resetTrackedSaveCount?.()
  })
}

test.describe('editor mode document timestamps', () => {
  test.beforeEach(async ({ page }) => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
    fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
    alphaPath = path.join(tempDocumentRoot, 'project/alpha-project.md')
    newerPath = path.join(tempDocumentRoot, 'note/note-b.md')

    fixtureFiles.setMarkdownModifiedTimes(new Date('2026-01-01T10:00:00Z'))
    fixtureFiles.setModifiedTime(newerPath, new Date('2026-01-01T12:00:00Z'))

    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await installSaveTracker(page)
    await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('keyboard-only editor toggles preserve document timestamps, but real edits still save', async ({ page }) => {
    await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
    await resetTrackedSaveCount(page)

    const modifiedBeforeToggle = fixtureFiles.modifiedTime(alphaPath)

    await page.keyboard.press('ControlOrMeta+Backslash')
    await expect(page.locator(RAW_EDITOR)).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(700)
    expect(fixtureFiles.modifiedTime(alphaPath)).toBe(modifiedBeforeToggle)

    await page.keyboard.press('ControlOrMeta+Backslash')
    await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(700)
    expect(fixtureFiles.modifiedTime(alphaPath)).toBe(modifiedBeforeToggle)

    expect(await trackedSaveCount(page)).toBe(0)

    await page.keyboard.press('ControlOrMeta+Backslash')
    await expect(page.locator(RAW_EDITOR)).toBeVisible({ timeout: 5_000 })

    const rawContent = await getRawEditorContent(page)
    const appendedText = `Actual raw edit ${Date.now()}`
    await setRawEditorContent(page, `${rawContent}\n\n${appendedText}`)
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s')
    await page.waitForTimeout(300)

    await expect.poll(() => fixtureFiles.modifiedTime(alphaPath)).toBeGreaterThan(modifiedBeforeToggle)
    await expect.poll(() => trackedSaveCount(page)).toBeGreaterThan(0)

    await page.keyboard.press('ControlOrMeta+Backslash')
    await expect(page.locator('.bn-editor')).toContainText(appendedText, { timeout: 5_000 })
  })
})
