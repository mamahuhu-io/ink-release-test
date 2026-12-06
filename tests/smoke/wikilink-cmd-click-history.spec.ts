import { test, expect, type Page } from '@playwright/test'
import path from 'node:path'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { openFixtureDocument, reloadFixtureDocuments } from '../helpers/fixtureDocumentNavigation'

let tempDocumentRoot: string

type LinkErrorMessage = { message: string }
type OpenedUrlExpectation = { url: string; count: number }
type FixtureNoteRequest = { content: string; filePath: string; page: Page }

async function openNote(page: Page, title: string) {
  await openFixtureDocument(page, tempDocumentRoot, title)
}

async function expectActiveHeading(page: Page, title: string) {
  await expect(page.locator('.bn-editor h1').first()).toHaveText(title, { timeout: 5_000 })
}

function isStaleLinkClickError({ message }: LinkErrorMessage): boolean {
  return (
    message.includes('dispatchEvent') ||
    message.includes('nodeDOM') ||
    message.includes('view is not available')
  )
}

function trackStaleLinkClickErrors(page: Page): string[] {
  const messages: string[] = []
  page.on('pageerror', (error) => {
    if (isStaleLinkClickError({ message: error.message })) messages.push(error.message)
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && isStaleLinkClickError({ message: message.text() })) {
      messages.push(message.text())
    }
  })
  return messages
}

async function appendToProjectParagraph(page: Page, marker: string): Promise<void> {
  const paragraph = page.locator('.bn-editor p')
    .filter({ hasText: 'This is a test project that references other notes.' })
    .first()
  await expect(paragraph).toBeVisible({ timeout: 5_000 })

  const box = await paragraph.boundingBox()
  if (!box) throw new Error('Expected editable paragraph bounds')
  await paragraph.click({
    position: {
      x: Math.max(1, box.width - 2),
      y: Math.max(1, box.height / 2),
    },
  })
  await page.keyboard.press('End')
  await page.keyboard.type(` ${marker}`)
}

async function readFixtureNote(page: Page, filePath: string): Promise<string> {
  const response = await page.request.get(`/api/documents/content?path=${encodeURIComponent(filePath)}`)
  expect(response.ok()).toBe(true)
  const payload = await response.json() as { content: string }
  return payload.content
}

async function readFixtureNoteIfExists(page: Page, filePath: string): Promise<string | null> {
  const response = await page.request.get(`/api/documents/content?path=${encodeURIComponent(filePath)}`)
  if (!response.ok()) return null
  const payload = await response.json() as { content: string }
  return payload.content
}

async function expectFileToContain(page: Page, filePath: string, marker: string): Promise<void> {
  await expect.poll(() => readFixtureNote(page, filePath), { timeout: 10_000 }).toContain(marker)
}

async function reloadDocuments(page: Page): Promise<void> {
  await reloadFixtureDocuments(page)
}

async function stubExternalLinkOpens(page: Page): Promise<void> {
  await page.evaluate(() => {
    const testWindow = window as typeof window & {
      __openedEditorUrls?: string[]
      isTauri?: boolean
      open: typeof window.open
    }
    testWindow.isTauri = false
    testWindow.__openedEditorUrls = []
    testWindow.open = ((url: string | URL | undefined) => {
      if (url) testWindow.__openedEditorUrls?.push(String(url))
      return null
    }) as typeof window.open
  })
}

async function expectOpenedUrlCount(page: Page, expectation: OpenedUrlExpectation): Promise<void> {
  await expect.poll(
    () => page.evaluate(() => {
      const testWindow = window as typeof window & { __openedEditorUrls?: string[] }
      return testWindow.__openedEditorUrls ?? []
    }),
    { timeout: 5_000 },
  ).toHaveLength(expectation.count)
  await expect.poll(
    () => page.evaluate((expectedUrl) => {
      const testWindow = window as typeof window & { __openedEditorUrls?: string[] }
      return (testWindow.__openedEditorUrls ?? []).filter(url => url === expectedUrl).length
    }, expectation.url),
    { timeout: 5_000 },
  ).toBe(expectation.count)
}

async function dispatchModifiedLinkActivation(link: Locator): Promise<void> {
  await link.evaluate((element) => {
    const target = element.firstChild ?? element
    target.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    }))
    target.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    }))
  })
}

async function writeFixtureNote({ content, filePath, page }: FixtureNoteRequest): Promise<void> {
  const response = await page.request.post('/api/documents/save', {
    data: { path: filePath, content },
  })
  expect(response.ok()).toBe(true)
}

async function writeInlineUrlNote(page: Page, filePath: string): Promise<void> {
  await writeFixtureNote({ filePath, page, content: `---
Is A: Note
Status: Active
---

# Inline Link Reload

Use [regular link](https://example.com) beside [[Note B]] after reload.
` })
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('@smoke Cmd-clicking an existing wikilink preserves Back/Forward history', async ({ page }) => {
  await openNote(page, 'Alpha Project')
  await expectActiveHeading(page, 'Alpha Project')

  const wikilink = page.locator('.bn-editor .wikilink').filter({ hasText: 'Note B' }).first()
  await expect(wikilink).toBeVisible()

  await wikilink.click({ modifiers: ['Meta'] })
  await expectActiveHeading(page, 'Note B')

  await page.keyboard.press('Meta+ArrowLeft')
  await expectActiveHeading(page, 'Alpha Project')

  await page.keyboard.press('Meta+ArrowRight')
  await expectActiveHeading(page, 'Note B')

  await openNote(page, 'Note C')
  await expectActiveHeading(page, 'Note C')

  await page.keyboard.press('Meta+ArrowLeft')
  await expectActiveHeading(page, 'Note B')
})

test('Cmd-clicking a wikilink after rich-edit autosave does not dispatch through stale link nodes', async ({ page }) => {
  const staleClickErrors = trackStaleLinkClickErrors(page)
  const marker = `autosaved wikilink click ${Date.now()}`
  const alphaPath = path.join(tempDocumentRoot, 'project', 'alpha-project.md')

  await openNote(page, 'Alpha Project')
  await expectActiveHeading(page, 'Alpha Project')

  await appendToProjectParagraph(page, marker)
  await expectFileToContain(page, alphaPath, marker)

  const wikilink = page.locator('.bn-editor .wikilink').filter({ hasText: 'Note B' }).first()
  await expect(wikilink).toBeVisible()

  await wikilink.click()
  await expectActiveHeading(page, 'Alpha Project')
  expect(staleClickErrors).toEqual([])

  await wikilink.click({ modifiers: ['Meta'] })
  await expectActiveHeading(page, 'Note B')
  expect(staleClickErrors).toEqual([])
})

test('Cmd-clicking an inline URL after a document root reload does not dispatch through stale link nodes', async ({ page }) => {
  const staleClickErrors = trackStaleLinkClickErrors(page)
  const filePath = path.join(tempDocumentRoot, 'note', 'inline-link-reload.md')

  await writeInlineUrlNote(page, filePath)
  await reloadDocuments(page)
  await openNote(page, 'Inline Link Reload')
  await expectActiveHeading(page, 'Inline Link Reload')
  await stubExternalLinkOpens(page)

  const inlineUrl = page.locator('.bn-editor a[href="https://example.com"]').first()
  await expect(inlineUrl).toBeVisible({ timeout: 5_000 })

  await dispatchModifiedLinkActivation(inlineUrl)
  await expectOpenedUrlCount(page, { url: 'https://example.com', count: 1 })
  expect(staleClickErrors).toEqual([])

  await reloadDocuments(page)
  await expect(page.locator('.bn-editor')).toContainText('regular link')

  await dispatchModifiedLinkActivation(inlineUrl)
  await expectOpenedUrlCount(page, { url: 'https://example.com', count: 2 })
  expect(staleClickErrors).toEqual([])
})

test('@smoke unresolved wikilinks create beside the source through pointer and keyboard activation', async ({ page }) => {
  test.setTimeout(30_000)
  const sourcePath = path.join(tempDocumentRoot, 'project', 'unresolved-source.md')
  const source = '# Unresolved Source\n\n[[new-note-topic]]\n\n[[keyboard-note-topic]]\n'
  await writeFixtureNote({ filePath: sourcePath, page, content: source })
  await reloadDocuments(page)
  await openNote(page, 'Unresolved Source')
  await expectActiveHeading(page, 'Unresolved Source')
  await page.locator('.bn-editor .wikilink[data-target="new-note-topic"]').click({ modifiers: ['Meta'] })
  await expect(page.getByRole('tab', { selected: true })).toContainText('new-note-topic.md')
  const pointerPath = path.join(tempDocumentRoot, 'project', 'new-note-topic.md')
  await expect.poll(() => readFixtureNoteIfExists(page, pointerPath)).not.toBeNull()
  expect(await readFixtureNote(page, pointerPath)).not.toContain('type: Note')
  await page.keyboard.press('Meta+ArrowLeft')
  await expectActiveHeading(page, 'Unresolved Source')
  const keyboardLink = page.locator('.bn-editor .wikilink[data-target="keyboard-note-topic"]')
  await expect(keyboardLink).toHaveAttribute('role', 'link')
  await expect(keyboardLink).toHaveAttribute('tabindex', '0')
  await keyboardLink.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { selected: true })).toContainText('keyboard-note-topic.md')
  await expect.poll(() => readFixtureNoteIfExists(page, path.join(tempDocumentRoot, 'project', 'keyboard-note-topic.md'))).not.toBeNull()
  expect(await readFixtureNote(page, sourcePath)).toBe(source)
})
