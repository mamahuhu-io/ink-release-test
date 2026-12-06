import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { openFixtureDocument, revealFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { triggerMenuCommand } from './testBridge'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles
type SaveBeforeSwitchProbeWindow = Window & typeof globalThis & {
  __mockHandlers?: Record<string, (args?: Record<string, unknown>) => unknown>
  __saveBeforeSwitchProbe?: {
    calls: Array<{ path: string; content: string }>
    release: () => void
  }
  __saveBeforeSwitchProbeGate?: Promise<void>
}

interface CodeMirrorContentElement extends Element {
  cmTile?: {
    view?: {
      dispatch: (transaction: { changes: { from: number; insert: string; to: number } }) => void
      state: { doc: { length: number; toString: () => string } }
    }
  }
}

function isReactUpdateLoop(message: string): boolean {
  return (
    message.includes('Maximum update depth') ||
    message.includes('React error #185') ||
    message.includes('#185')
  )
}

function collectReactUpdateLoopErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => {
    if (isReactUpdateLoop(error.message)) errors.push(error.message)
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && isReactUpdateLoop(message.text())) {
      errors.push(message.text())
    }
  })
  return errors
}

async function openNote(page: Page, title: string) {
  await openFixtureDocument(page, tempDocumentRoot, title)
}

async function openRawMode(page: Page) {
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 5_000 })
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

async function placeCaretAtEndOfBlock(page: Page, blockIndex: number): Promise<void> {
  const block = page.locator('.bn-block-content').nth(blockIndex)
  await expect(block).toBeVisible({ timeout: 5_000 })

  const placed = await block.evaluate((element) => {
    const editable = element.closest('[contenteditable="true"]')
    if (editable instanceof HTMLElement) editable.focus()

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

function initializeDelayedSaveProbeState(): void {
  const probeWindow = window as SaveBeforeSwitchProbeWindow
  let releaseSave: (() => void) | null = null
  probeWindow.__saveBeforeSwitchProbeGate = new Promise<void>((resolve) => { releaseSave = resolve })
  probeWindow.__saveBeforeSwitchProbe = {
    calls: [],
    release: () => { releaseSave?.() },
  }
}

function installDelayedSaveProbeInterceptor(): void {
  const probeWindow = window as SaveBeforeSwitchProbeWindow

  const readStringArg = (args: Record<string, unknown> | undefined, key: string) => {
    const value = args?.[key]
    return typeof value === 'string' ? value : ''
  }

  const patchHandlers = (handlers?: Record<string, (args?: Record<string, unknown>) => unknown> | null) => {
    if (!handlers) return null
    if (Reflect.get(handlers, '__saveBeforeSwitchProbePatched') === true) return handlers

    const originalSave = handlers.save_document_source
    if (!originalSave) throw new Error('save_document_source handler is unavailable')

    handlers.save_document_source = async (args?: Record<string, unknown>) => {
      probeWindow.__saveBeforeSwitchProbe?.calls.push({
        path: readStringArg(args, 'path'),
        content: readStringArg(args, 'content'),
      })
      await probeWindow.__saveBeforeSwitchProbeGate
      return originalSave(args)
    }
    Object.defineProperty(handlers, '__saveBeforeSwitchProbePatched', {
      configurable: true,
      enumerable: false,
      value: true,
    })
    return handlers
  }

  let ref = patchHandlers(probeWindow.__mockHandlers)
  Object.defineProperty(probeWindow, '__mockHandlers', {
    configurable: true,
    get() {
      return patchHandlers(ref) ?? ref
    },
    set(value) {
      ref = patchHandlers(value)
    },
  })
}

async function installDelayedSaveProbe(page: Page): Promise<void> {
  await page.evaluate(initializeDelayedSaveProbeState)
  await page.evaluate(installDelayedSaveProbeInterceptor)
}

async function releaseDelayedSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probeWindow = window as SaveBeforeSwitchProbeWindow
    probeWindow.__saveBeforeSwitchProbe?.release()
  })
}

async function delayedSaveCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const probeWindow = window as SaveBeforeSwitchProbeWindow
    return probeWindow.__saveBeforeSwitchProbe?.calls.length ?? 0
  })
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('@smoke switching notes persists unsaved raw edits without waiting for the debounce window', async ({ page }) => {
  const noteBPath = path.join(tempDocumentRoot, 'note', 'note-b.md')
  const appendedText = `Flushed before note switch ${Date.now()}`

  await openNote(page, 'Note B')
  await openRawMode(page)

  const rawContent = await getRawEditorContent(page)
  await setRawEditorContent(page, `${rawContent}\n\n${appendedText}`)
  await page.waitForTimeout(100)

  await openNote(page, 'Alpha Project')

  await expect(page.getByRole('tab', { selected: true })).toContainText('alpha-project', { timeout: 5_000 })
  await expect.poll(async () => getRawEditorContent(page)).toContain('# Alpha Project')
  await expect.poll(
    () => fixtureFiles.read(noteBPath),
    { timeout: 450, intervals: [50, 100, 100, 100, 100] },
  ).toContain(appendedText)
})

test('@smoke switching notes during a slow rich-editor save writes once and opens the latest note', async ({ page }) => {
  const errors = collectReactUpdateLoopErrors(page)
  const noteBPath = path.join(tempDocumentRoot, 'note', 'note-b.md')
  const appendedText = `Slow rich save before switch ${Date.now()}`
  const alphaButton = await revealFixtureDocument(page, tempDocumentRoot, 'Alpha Project')
  const noteCButton = await revealFixtureDocument(page, tempDocumentRoot, 'Note C')

  await installDelayedSaveProbe(page)
  await openNote(page, 'Note B')
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Note B', { timeout: 5_000 })

  await placeCaretAtEndOfBlock(page, 1)
  await page.keyboard.type(` ${appendedText}`, { delay: 10 })
  await expect(page.locator('.bn-block-content').filter({ hasText: appendedText })).toBeVisible({ timeout: 5_000 })
  await page.waitForTimeout(100)
  await triggerMenuCommand(page, 'file-save')
  await expect.poll(() => delayedSaveCount(page), { timeout: 5_000 }).toBe(1)

  await alphaButton.click()
  await noteCButton.click()

  await expect.poll(() => delayedSaveCount(page), { timeout: 5_000 }).toBe(1)
  await releaseDelayedSave(page)

  await expect(page.getByRole('tab', { selected: true })).toContainText('note-c', { timeout: 10_000 })
  await expect.poll(
    () => fixtureFiles.read(noteBPath),
    { timeout: 10_000 },
  ).toContain(appendedText)
  expect(errors).toEqual([])
})

test('@smoke note navigation stays out of rich-editor undo history', async ({ page }) => {
  await openNote(page, 'Note B')
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Note B', { timeout: 5_000 })

  await openNote(page, 'Alpha Project')
  await expect(page.locator('.bn-editor h1').first()).toHaveText('Alpha Project', { timeout: 5_000 })
  await placeCaretAtEndOfBlock(page, 1)

  await page.keyboard.press('Meta+z')

  await expect(page.locator('.bn-editor h1').first()).toHaveText('Alpha Project')
  await expect(page.locator('.bn-editor')).toContainText('This is a test project')
})

test('@smoke deleting an Owner source field after switching documents keeps the current document editable', async ({ page }) => {
  const alphaPath = path.join(tempDocumentRoot, 'project', 'alpha-project.md')

  await openNote(page, 'Note B')
  await openRawMode(page)
  await expect.poll(() => getRawEditorContent(page)).toContain('Status:')

  await openNote(page, 'Alpha Project')
  await expect(page.getByRole('tab', { selected: true })).toContainText('alpha-project')
  await expect(page.locator('.cm-content')).toBeVisible()
  const originalSource = await getRawEditorContent(page)
  expect(originalSource).toContain('Owner:')
  const withoutOwner = originalSource.replace(/^Owner:.*\r?\n/m, '')
  await setRawEditorContent(page, withoutOwner)
  await triggerMenuCommand(page, 'file-save')
  await expect.poll(() => fixtureFiles.read(alphaPath)).toBe(withoutOwner)
  await expect.poll(() => getRawEditorContent(page)).not.toContain('Owner:')
  await setRawEditorContent(page, `${withoutOwner}\n\nEditable after Owner deletion.`)
  await triggerMenuCommand(page, 'file-save')
  await expect.poll(() => fixtureFiles.read(alphaPath)).toBe(`${withoutOwner}\n\nEditable after Owner deletion.`)
})
