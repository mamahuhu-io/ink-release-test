import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import type { EditorView } from '@codemirror/view'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRoot,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

interface AutosaveProbeWindow {
  __autosaveProbe?: Array<{ path: string; content: string }>
}

let tempDocumentRoot: string

async function openNote(page: Page, title: string) {
  await openFixtureDocument(page, tempDocumentRoot, title)
}

async function openRawMode(page: Page) {
  await page.getByRole('button', { name: 'Open the raw editor' }).click()
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 10_000 })
}

async function setRawEditorContent(page: Page, content: string) {
  await page.evaluate((nextContent) => {
    const el = document.querySelector('.cm-content')
    if (!el) throw new Error('CodeMirror content element is missing')
    const view = (el as Element & { cmTile?: { view?: EditorView } }).cmTile?.view
    if (!view) throw new Error('CodeMirror view is missing')
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: nextContent },
    })
  }, content)
}

async function installAutosaveProbe(page: Page) {
  await page.evaluate(() => {
    const probeWindow = window as typeof window & AutosaveProbeWindow
    const nativeFetch = window.fetch.bind(window)
    const calls: Array<{ path: string; content: string }> = []
    probeWindow.__autosaveProbe = calls

    function requestUrl(input: RequestInfo | URL): string {
      return typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString()
    }

    async function requestBody(input: RequestInfo | URL, init?: RequestInit): Promise<string> {
      return init?.body === undefined && input instanceof Request
        ? await input.clone().text()
        : String(init?.body ?? '')
    }

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input)
      if (url.endsWith('/api/documents/save')) {
        const bodyText = await requestBody(input, init)
        const body = JSON.parse(bodyText) as { path?: unknown; content?: unknown }
        calls.push({
          path: String(body.path ?? ''),
          content: String(body.content ?? ''),
        })
      }
      return nativeFetch(input, init)
    }
  })
}

function isTransientNavigationError(error: unknown): boolean {
  return error instanceof Error
    && (error.message.includes('ERR_ABORTED') || error.message.includes('Timeout'))
}

async function openFixtureDocumentRootAfterTransientReload(page: Page, documentRootPath: string) {
  page.setDefaultNavigationTimeout(20_000)
  try {
    await openFixtureDocumentRoot(page, documentRootPath)
  } catch (error) {
    if (!isTransientNavigationError(error)) throw error
    await openFixtureDocumentRoot(page, documentRootPath)
  }
}

async function warmAppBundle(page: Page) {
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 120_000 })
  } catch (error) {
    if (!isTransientNavigationError(error)) throw error
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 120_000 })
  }
  await page.waitForFunction(
    () => Boolean(document.querySelector('#root')?.childElementCount),
    undefined,
    { timeout: 30_000 },
  )
}

async function readAutosaveProbe(page: Page) {
  return page.evaluate(() => {
    const probeWindow = window as typeof window & AutosaveProbeWindow
    return probeWindow.__autosaveProbe ?? []
  })
}

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(180_000)
  const warmupPage = await browser.newPage()
  try {
    await warmAppBundle(warmupPage)
  } finally {
    await warmupPage.close()
  }
})

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootAfterTransientReload(page, tempDocumentRoot)
  await installAutosaveProbe(page)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('@smoke autosave waits for idle typing and persists the latest draft only', async ({ page }) => {
  const filePath = path.join(tempDocumentRoot, 'note', 'note-b.md')
  const firstDraft = `# Note B\n\nLow-end autosave first draft ${Date.now()}`
  const latestDraft = `${firstDraft}\n\nLatest draft after continued typing`

  await openNote(page, 'Note B')
  await openRawMode(page)
  await setRawEditorContent(page, firstDraft)
  await page.waitForTimeout(900)
  await setRawEditorContent(page, latestDraft)
  await page.waitForTimeout(450)

  expect(await readAutosaveProbe(page)).toEqual([])

  await expect.poll(() => readAutosaveProbe(page), { timeout: 5_000 }).toEqual([
    expect.objectContaining({ path: filePath, content: latestDraft }),
  ])
  expect(new FixtureDocumentFiles(tempDocumentRoot).read(filePath)).toBe(latestDraft)
})
