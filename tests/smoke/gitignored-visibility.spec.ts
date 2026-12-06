import { lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette, sendShortcut } from './helpers'

const IGNORED_DIR = 'ignored-local'
const IGNORED_TITLE = 'Ignored Local Note'
const IGNORED_NEEDLE = 'gitignored-visibility-needle'
const IGNORED_FILENAME = 'ignored-local-note.md'
const QUICK_OPEN_INPUT = '[data-testid="quick-open-palette"] input[placeholder="Search files"]'
const GLOBAL_SEARCH_PANEL = 'div.fixed.inset-0:has(button[aria-label="Close search"])'
const GLOBAL_SEARCH_INPUT = `${GLOBAL_SEARCH_PANEL} input[placeholder="Search files"]`

let tempDocumentRoot: string

const FIXTURE_PATHS = new Set(['.gitignore', 'ignored-local', 'ignored-local/ignored-local-note.md'])

function fixtureTarget(root: string, relative: string): URL {
  if (root !== tempDocumentRoot || lstatSync(root).isSymbolicLink() || !FIXTURE_PATHS.has(relative)) {
    throw new Error('Expected an owned fixture directory')
  }
  const canonicalRoot = `${realpathSync(root)}/`
  const base = pathToFileURL(canonicalRoot)
  const target = new URL(relative, base)
  if (!fileURLToPath(target).startsWith(canonicalRoot)) throw new Error('Target outside owned fixture')
  let ancestor = base
  for (const part of relative.split('/')) {
    ancestor = new URL(part, ancestor)
    if (lstatSync(ancestor, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error('Symlink outside owned fixture boundary')
    }
    ancestor = new URL(`${ancestor.href}/`)
  }
  return target
}

function writeIgnoredFixture(documentRootPath: string): void {
  const ignoreFile = fixtureTarget(documentRootPath, '.gitignore')
  const ignoredDirectory = fixtureTarget(documentRootPath, 'ignored-local')
  const ignoredNote = fixtureTarget(documentRootPath, 'ignored-local/ignored-local-note.md')
  writeFileSync(ignoreFile, `${IGNORED_DIR}/\n`)
  mkdirSync(ignoredDirectory, { recursive: true })
  writeFileSync(
    ignoredNote,
    `---\ntype: Note\n---\n# ${IGNORED_TITLE}\n\n${IGNORED_NEEDLE}\n`,
  )
}

async function installGitignoredVisibilityHarness(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(window.__mockHandlers?.list_document_files))
  await page.evaluate(({ ignoredDir }) => {
    type Handler = (args?: Record<string, unknown>) => unknown
    type SearchResponse = { results: Array<{ path: string }>; elapsed_ms: number }
    type Settings = Record<string, unknown> & { hide_gitignored_files?: boolean | null }

    const handlers = window.__mockHandlers as Record<string, Handler>
    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      get: () => handlers,
      set: (nextHandlers) => Object.assign(handlers, nextHandlers),
    })
    const originalGetSettings = handlers.get_settings?.bind(handlers)
    const originalList = handlers.list_document_files.bind(handlers)
    const originalReload = handlers.refresh_document_index.bind(handlers)
    const originalSearch = handlers.search_document_files.bind(handlers)
    let settings: Settings = {
      ...((originalGetSettings?.() as Settings | undefined) ?? {}),
      hide_gitignored_files: null,
    }

    const ignoredPathFragment = `/${ignoredDir}/`
    const isIgnoredPath = (candidate: string) =>
      candidate.includes(ignoredPathFragment) || candidate.includes(`\\${ignoredDir}\\`)
    const shouldShowPath = (candidate: string) =>
      settings.hide_gitignored_files === false || !isIgnoredPath(candidate)
    const filterEntries = (entries: Array<{ path: string }>) =>
      entries.filter((entry) => shouldShowPath(entry.path))

    handlers.get_settings = () => settings
    handlers.save_settings = (args?: Record<string, unknown>) => {
      settings = { ...settings, ...((args?.settings as Settings | undefined) ?? {}) }
      return null
    }
    handlers.list_document_files = async (args?: Record<string, unknown>) =>
      filterEntries(await originalList(args) as Array<{ path: string }>)
    handlers.refresh_document_index = async (args?: Record<string, unknown>) =>
      filterEntries(await originalReload(args) as Array<{ path: string }>)
    handlers.search_document_files = async (args?: Record<string, unknown>) => {
      const response = await originalSearch(args) as SearchResponse
      return {
        ...response,
        results: response.results.filter((result) => shouldShowPath(result.path)),
      }
    }
  }, { ignoredDir: IGNORED_DIR })
}

async function reloadDocumentsFromCommandPalette(page: Page): Promise<void> {
  await openCommandPalette(page)
  await executeCommand(page, 'Reload Vault')
  await expect(page.locator('input[placeholder="Type a command..."]')).not.toBeVisible()
}

async function openQuickOpen(page: Page): Promise<void> {
  await page.locator('body').click()
  await sendShortcut(page, 'p', ['Control'])
  await expect(page.locator(QUICK_OPEN_INPUT)).toBeVisible()
}

async function expectQuickOpenResult(page: Page, visible: boolean): Promise<void> {
  await openQuickOpen(page)
  await page.locator(QUICK_OPEN_INPUT).fill(IGNORED_FILENAME)
  const result = page.getByTestId('quick-open-palette').getByText(IGNORED_FILENAME, { exact: true })
  await expect(result).toHaveCount(visible ? 1 : 0, { timeout: 5_000 })
  await page.keyboard.press('Escape')
}

async function expectGlobalSearchResult(page: Page, visible: boolean): Promise<void> {
  await page.locator('body').click()
  await sendShortcut(page, 'f', ['Control', 'Shift'])
  await expect(page.locator(GLOBAL_SEARCH_INPUT)).toBeVisible()
  await page.locator(GLOBAL_SEARCH_INPUT).fill(IGNORED_NEEDLE)
  const result = page.locator(GLOBAL_SEARCH_PANEL).getByText(IGNORED_FILENAME, { exact: true })
  await expect(result).toHaveCount(visible ? 1 : 0, { timeout: 5_000 })
  await page.keyboard.press('Escape')
}

test.describe('Gitignored visibility', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(90_000)
    tempDocumentRoot = createFixtureDocumentRootCopy()
    writeIgnoredFixture(tempDocumentRoot)
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await installGitignoredVisibilityHarness(page)
    await reloadDocumentsFromCommandPalette(page)
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('Gitignored document root content hides by default and reappears from the command palette', async ({ page }) => {
    await expectQuickOpenResult(page, false)
    await expectGlobalSearchResult(page, false)

    await openCommandPalette(page)
    await executeCommand(page, 'Toggle Gitignored Files Visibility')
    await expect(page.locator('input[placeholder="Type a command..."]')).not.toBeVisible()

    await expectQuickOpenResult(page, true)
    await expectGlobalSearchResult(page, true)
  })
})

test('fixture writes reject roots not owned by this test', () => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
  try {
    expect(() => writeIgnoredFixture(`${tempDocumentRoot}/../unowned-fixture`)).toThrow(/owned fixture/)
    expect(() => fixtureTarget(tempDocumentRoot, '../outside.md')).toThrow(/owned fixture/)
    expect(() => fixtureTarget(tempDocumentRoot, '/absolute.md')).toThrow(/owned fixture/)
    writeIgnoredFixture(tempDocumentRoot)
    expect(readFileSync(fixtureTarget(tempDocumentRoot, '.gitignore'), 'utf8')).toBe(`${IGNORED_DIR}/\n`)
    expect(readFileSync(fixtureTarget(tempDocumentRoot, 'ignored-local/ignored-local-note.md'), 'utf8'))
      .toBe(`---\ntype: Note\n---\n# ${IGNORED_TITLE}\n\n${IGNORED_NEEDLE}\n`)
  } finally {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  }
})

test('fixture writes reject a symlinked ancestor before writing any fixture bytes', () => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
  const outside = createFixtureDocumentRootCopy()
  try {
    const ignoredDirectory = fixtureTarget(tempDocumentRoot, 'ignored-local')
    const ignoreFile = fixtureTarget(tempDocumentRoot, '.gitignore')
    writeFileSync(ignoreFile, 'preserve\n')
    symlinkSync(outside, ignoredDirectory, 'dir')
    expect(() => writeIgnoredFixture(tempDocumentRoot)).toThrow(/Symlink/)
    expect(readFileSync(ignoreFile, 'utf8')).toBe('preserve\n')
  } finally {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
    removeFixtureDocumentRootCopy(outside)
  }
})
