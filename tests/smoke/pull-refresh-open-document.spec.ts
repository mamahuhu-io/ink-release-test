import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'path'
import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles

interface EditorSwapProbeWindow {
  __editorSwapEvents?: string[]
}

async function openNote(page: Page, title: string) {
  await openFixtureDocument(page, tempDocumentRoot, title)
}

async function stubUpdatedPull(page: Page, updatedFile: string) {
  await page.evaluate((filePath) => {
    window.__mockHandlers!.git_pull = () => ({
      status: 'updated',
      message: 'Pulled 1 update from remote',
      updatedFiles: [filePath],
      conflictFiles: [],
    })
  }, updatedFile)
}

async function pullFromRemote(page: Page) {
  await openCommandPalette(page)
  await executeCommand(page, 'Pull from Remote')
}

async function triggerPullCommand(page: Page) {
  await page.evaluate(() => {
    window.__inkTest?.dispatchAppCommand?.('git-pull')
  })
}

async function installEditorSwapProbe(page: Page) {
  await page.evaluate(() => {
    const probeWindow = window as typeof window & EditorSwapProbeWindow
    probeWindow.__editorSwapEvents = []
    window.addEventListener('ink:editor-tab-swapped', (event) => {
      const customEvent = event as CustomEvent<{ path?: string }>
      probeWindow.__editorSwapEvents?.push(customEvent.detail?.path ?? '')
    })
  })
}

async function readEditorSwapCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const probeWindow = window as typeof window & EditorSwapProbeWindow
    return probeWindow.__editorSwapEvents?.length ?? 0
  })
}

async function placeCaretAtEndOfBlock(page: Page, blockIndex: number) {
  const block = page.locator('.bn-block-content').nth(blockIndex)
  await expect(block).toBeVisible({ timeout: 5_000 })

  const placed = await block.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let lastTextNode: Text | null = null
    while (walker.nextNode()) {
      if (walker.currentNode.textContent) lastTextNode = walker.currentNode as Text
    }
    if (!lastTextNode) return false

    const range = document.createRange()
    range.setStart(lastTextNode, lastTextNode.textContent?.length ?? 0)
    range.collapse(true)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
    return true
  })

  expect(placed).toBe(true)
}

async function expectEditorFocused(page: Page): Promise<void> {
  await expect.poll(async () => page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null
    return Boolean(active?.isContentEditable || active?.closest('[contenteditable="true"]'))
  }), { timeout: 5_000 }).toBe(true)
}

async function activeSelectionBlockType(page: Page): Promise<string | null> {
  return page.evaluate(() => window.getSelection()?.anchorNode?.parentElement
    ?.closest('.bn-block-content')?.getAttribute('data-content-type') ?? null)
}

async function activeSelectionText(page: Page): Promise<string | null> {
  return page.evaluate(() => window.getSelection()?.anchorNode?.textContent ?? null)
}

async function readEditorScrollTop(page: Page): Promise<number> {
  return page.locator('.editor-scroll-area').evaluate((element) => element.scrollTop)
}

function makeLongNoteBody(paragraphCount: number): string {
  return Array.from(
    { length: paragraphCount },
    (_, index) => `Pull refresh paragraph ${index + 1}.`,
  ).join('\n\n')
}

test.describe('Pull refreshes the open note immediately', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(60_000)
    tempDocumentRoot = createFixtureDocumentRootCopy()
    fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await page.setViewportSize({ width: 1600, height: 900 })
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('successful pull refreshes the open editor and preserves the document path', async ({ page }) => {
    const originalTitle = 'Note B'
    const pulledTitle = `Pulled Note B ${Date.now()}`
    const pulledBody = `Pulled change ${Date.now()}`
    const filePath = path.join(tempDocumentRoot, 'note', 'note-b.md')

    await openNote(page, originalTitle)
    await expect(page.locator('.bn-editor h1').first()).toHaveText(originalTitle, { timeout: 5_000 })
    await placeCaretAtEndOfBlock(page, 1)
    await expectEditorFocused(page)

    fixtureFiles.write(filePath, `---
Is A: Note
Status: Active
---

# ${pulledTitle}

${pulledBody}
`)
    await stubUpdatedPull(page, filePath)

    await pullFromRemote(page)

    await expect(page.getByText('Pulled 1 update(s) from remote')).toBeVisible({ timeout: 5_000 })
    await expect(page.locator('.bn-editor h1').first()).toHaveText(pulledTitle, { timeout: 5_000 })
    await expect(page.locator('.bn-editor')).toContainText(pulledBody, { timeout: 5_000 })

    await expect(page.getByRole('button', { name: 'note-b.md', exact: true })).toBeVisible()
    await expect(page.getByRole('tab', { selected: true })).toContainText('note-b.md')
    expect(fixtureFiles.read(filePath)).toContain(`# ${pulledTitle}\n\n${pulledBody}`)
    await expect(page.locator('.bn-editor h1').first()).not.toHaveText(originalTitle)
  })

  test('@smoke unrelated pull keeps the active editor mounted with selection in place', async ({ page }) => {
    const marker = `typing before unrelated pull ${Date.now()}`
    const noteBPath = path.join(tempDocumentRoot, 'note', 'note-b.md')
    const noteCPath = path.join(tempDocumentRoot, 'note', 'note-c.md')

    await openNote(page, 'Note B')
    await expect(page.locator('.bn-editor h1').first()).toHaveText('Note B', { timeout: 5_000 })
    await placeCaretAtEndOfBlock(page, 1)
    await page.keyboard.type(` ${marker}`, { delay: 20 })
    await expect(async () => {
      expect(fixtureFiles.read(noteBPath)).toContain(marker)
    }).toPass({ timeout: 10_000 })

    await installEditorSwapProbe(page)
    await expectEditorFocused(page)

    fixtureFiles.append(noteCPath, `\n\nUnrelated pulled change ${Date.now()}\n`)
    await stubUpdatedPull(page, noteCPath)

    await triggerPullCommand(page)

    await expect(page.getByText('Pulled 1 update(s) from remote')).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(500)
    expect(await readEditorSwapCount(page)).toBe(0)
    await expect.poll(() => activeSelectionBlockType(page), { timeout: 5_000 }).toBe('paragraph')
    await expectEditorFocused(page)
  })

  test('@smoke frontmatter-only pull preserves the active caret and scroll position', async ({ page }) => {
    const paragraphCount = 80
    const finalParagraph = `Pull refresh paragraph ${paragraphCount}.`
    const filePath = path.join(tempDocumentRoot, 'note', 'note-b.md')
    const body = makeLongNoteBody(paragraphCount)
    const noteContent = `---
Is A: Note
Status: Active
---

# Note B

${body}
`

    fixtureFiles.write(filePath, noteContent)
    await openNote(page, 'Note B')
    const finalBlock = page.locator('.bn-block-content').filter({ hasText: finalParagraph }).last()
    await finalBlock.scrollIntoViewIfNeeded()
    await placeCaretAtEndOfBlock(page, paragraphCount)
    await expectEditorFocused(page)
    const scrollTopBeforePull = await readEditorScrollTop(page)
    expect(scrollTopBeforePull).toBeGreaterThan(0)
    await expect.poll(() => activeSelectionText(page)).toContain(finalParagraph)
    await installEditorSwapProbe(page)

    fixtureFiles.write(filePath, noteContent.replace('Status: Active', 'Status: Reviewed'))
    await stubUpdatedPull(page, filePath)
    await triggerPullCommand(page)

    await expect(page.getByText('Pulled 1 update(s) from remote')).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(500)
    expect(await readEditorSwapCount(page)).toBe(0)
    await expect.poll(() => readEditorScrollTop(page)).toBe(scrollTopBeforePull)
    await expect.poll(() => activeSelectionText(page)).toContain(finalParagraph)
    await expectEditorFocused(page)
  })
})
