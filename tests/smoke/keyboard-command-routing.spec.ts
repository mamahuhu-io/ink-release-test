import { test, expect, type Page } from '@playwright/test'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { RUNTIME_STYLE_NONCE } from '../../src/lib/runtimeStyleNonce'
import {
  dispatchShortcutEvent,
  triggerMenuCommand,
  triggerShortcutCommand,
} from './testBridge'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const { default: appCommandManifest } = await import('../../src/shared/appCommandManifest.json', {
  with: { type: 'json' },
})

let tempDocumentRoot: string

const GLOBAL_SEARCH_INPUT = 'input[placeholder="Search files"]'
const GLOBAL_SEARCH_RESULTS = [
  { title: 'First Search Result', path: '/vault/first-search-result.md', snippet: 'first', score: 1, metadata_type: null },
  { title: 'Second Search Result', path: '/vault/second-search-result.md', snippet: 'second', score: 0.9, metadata_type: null },
  { title: 'Third Search Result', path: '/vault/third-search-result.md', snippet: 'third', score: 0.8, metadata_type: null },
]

async function openAlphaProjectInEditor(page: Page) {
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
  await openFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
  await page.locator('.bn-editor').click()
}

function collectRuntimeStyleCspSignals(page: Page): string[] {
  const messages: string[] = []

  page.on('pageerror', (error) => {
    messages.push(error.message)
  })

  page.on('console', (message) => {
    const text = message.text()
    if (
      /Content Security Policy|Refused to apply a stylesheet|Failed to insert placeholder CSS rule|style-src|insertRule/i
        .test(text)
    ) {
      messages.push(text)
    }
  })

  return messages
}

async function expectRuntimeStyleNonce(page: Page): Promise<void> {
  await expect.poll(async () => page.evaluate((nonce) => {
    const styles = Array.from(document.querySelectorAll('style')) as HTMLStyleElement[]
    return styles.some((style) => style.nonce === nonce)
  }, RUNTIME_STYLE_NONCE), { timeout: 5_000 }).toBe(true)
}

async function openQuickOpenFromKeyboard(page: Page): Promise<void> {
  await dispatchShortcutEvent(page, {
    key: 'p',
    code: 'KeyP',
    ctrlKey: false,
    metaKey: true,
    shiftKey: false,
    altKey: false,
    bubbles: true,
    cancelable: true,
  })
  await expect(page.getByTestId('quick-open-palette')).toBeVisible({ timeout: 5_000 })
}

function selectedQuickOpenTitle(page: Page) {
  return page.getByTestId('quick-open-palette').locator('div.bg-accent > button').first()
}

function quickOpenTitleAt(page: Page, index: number) {
  return page.getByTestId('quick-open-palette').getByRole('button').filter({ hasText: /\.md$/ }).nth(index)
}

async function installGlobalSearchResultsHarness(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(window.__mockHandlers?.search_document_files))
  await page.evaluate((results) => {
    type Handler = (args?: Record<string, unknown>) => unknown
    const handlers = window.__mockHandlers as Record<string, Handler>
    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      get: () => handlers,
      set: (nextHandlers) => Object.assign(handlers, nextHandlers),
    })
    handlers.search_document_files = () => ({ results, elapsed_ms: 1 })
  }, GLOBAL_SEARCH_RESULTS)
}

function searchResultRow(page: Page, title: string) {
  return page.getByRole('listbox', { name: 'Search results', exact: true }).getByRole('option').filter({ hasText: title }).first()
}

async function expectSelectedSearchResult(page: Page, title: string): Promise<void> {
  await expect(searchResultRow(page, title)).toHaveClass(/bg-accent/)
}

test.describe('keyboard command routing', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('desktop menu-command bridge creates a note through the shared command path @smoke', async ({ page }) => {
    const runtimeStyleCspSignals = collectRuntimeStyleCspSignals(page)

    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await triggerMenuCommand(page, appCommandManifest.commands.fileNewDocument.id)

    await expect(page.getByRole('tab', { selected: true })).toContainText(/untitled-document-\d+/i, { timeout: 5_000 })
    await expectRuntimeStyleNonce(page)
    expect(runtimeStyleCspSignals).toEqual([])
  })



  test('desktop shortcut and menu bridges open quick open through the current command @smoke', async ({ page }) => {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)

    await openQuickOpenFromKeyboard(page)
    await expect(page.getByTestId('quick-open-palette').getByRole('textbox')).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('quick-open-palette')).not.toBeVisible({ timeout: 5_000 })

    await triggerMenuCommand(page, appCommandManifest.commands.fileQuickOpen.id)
    await expect(page.getByTestId('quick-open-palette')).toBeVisible({ timeout: 5_000 })
    await expect(page.getByTestId('quick-open-palette').getByRole('textbox')).toBeFocused()
  })

  test('quick open ignores a stationary pointer until it moves', async ({ page }) => {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await openQuickOpenFromKeyboard(page)

    const initialTitle = await selectedQuickOpenTitle(page).textContent()
    const secondTitle = quickOpenTitleAt(page, 1)
    const targetTitle = await secondTitle.textContent()
    const secondTitleBox = await secondTitle.boundingBox()
    if (!initialTitle) throw new Error('Quick open did not select an initial note')
    if (!targetTitle) throw new Error('Quick open did not render a second note title')
    if (!secondTitleBox) throw new Error('Quick open did not render a second note box')

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('quick-open-palette')).not.toBeVisible({ timeout: 5_000 })
    await page.mouse.move(
      secondTitleBox.x + secondTitleBox.width / 2,
      secondTitleBox.y + secondTitleBox.height / 2,
    )

    await openQuickOpenFromKeyboard(page)
    await expect(selectedQuickOpenTitle(page)).toHaveText(initialTitle)
    await page.keyboard.press('ArrowDown')
    await expect(selectedQuickOpenTitle(page)).toHaveText(targetTitle)
  })

  test('global search arrow keys move one result at a time @smoke', async ({ page }) => {
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await installGlobalSearchResultsHarness(page)

    await page.locator('body').click()
    await dispatchShortcutEvent(page, {
      key: 'f',
      code: 'KeyF',
      ctrlKey: false,
      metaKey: true,
      shiftKey: true,
      altKey: false,
      bubbles: true,
      cancelable: true,
    })
    const panel = page.getByRole('button', { name: 'Close search', exact: true }).locator('..')
    const input = panel.locator(GLOBAL_SEARCH_INPUT)
    await expect(input).toBeVisible({ timeout: 5_000 })
    await input.fill('search')
    await expect(searchResultRow(page, 'third-search-result.md')).toBeVisible({ timeout: 5_000 })

    await expectSelectedSearchResult(page, 'first-search-result.md')
    await page.keyboard.press('ArrowDown')
    await expectSelectedSearchResult(page, 'second-search-result.md')
    await page.waitForTimeout(550)
    await page.keyboard.press('ArrowDown')
    await expectSelectedSearchResult(page, 'third-search-result.md')
    await page.waitForTimeout(550)
    await page.keyboard.press('ArrowUp')
    await expectSelectedSearchResult(page, 'second-search-result.md')
  })



  test('renderer accepts a layout-produced backslash for the raw editor shortcut', async ({ page }) => {
    const runtimeStyleCspSignals = collectRuntimeStyleCspSignals(page)

    await openAlphaProjectInEditor(page)

    await dispatchShortcutEvent(page, {
      key: '\\',
      code: 'Digit7',
      ctrlKey: false,
      metaKey: true,
      shiftKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
    })
    await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible({ timeout: 5_000 })
    await expectRuntimeStyleNonce(page)

    await triggerShortcutCommand(page, appCommandManifest.commands.editToggleRawEditor.id)
    await expect(page.getByTestId('raw-editor-codemirror')).not.toBeVisible({ timeout: 5_000 })
    await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 5_000 })
    expect(runtimeStyleCspSignals).toEqual([])
  })

  test('desktop menu-command bridge toggles the AI panel, while the wrong modifier event does not', async ({ page }) => {
    await openAlphaProjectInEditor(page)

    await dispatchShortcutEvent(page, {
      key: 'l',
      code: 'KeyL',
      ctrlKey: false,
      metaKey: false,
      shiftKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
    })
    await page.waitForTimeout(200)
    await expect(page.getByTestId('ai-panel')).not.toBeVisible()

    await triggerMenuCommand(page, appCommandManifest.commands.viewToggleAiChat.id)
    await expect(page.getByTestId('ai-panel')).toBeVisible({ timeout: 5_000 })
    await expect(page.getByTitle('Close AI workspace')).toBeVisible()

    await triggerMenuCommand(page, appCommandManifest.commands.viewToggleAiChat.id)
    await expect(page.getByTestId('ai-panel')).not.toBeVisible({ timeout: 5_000 })
  })
})
