import path from 'node:path'
import { test, expect, type APIRequestContext } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let folder: string

async function writeDocument(request: APIRequestContext, filePath: string, content: string) {
  const response = await request.post('/api/documents/save', { data: { path: filePath, content } })
  expect(response.ok()).toBe(true)
}

async function readDocument(request: APIRequestContext, filePath: string): Promise<string> {
  const response = await request.get('/api/documents/content', { params: { path: filePath } })
  expect(response.ok()).toBe(true)
  return (await response.json()).content
}


async function documentExists(request: APIRequestContext, filePath: string): Promise<boolean> {
  return (await request.get('/api/documents/content', { params: { path: filePath } })).ok()
}


test.beforeEach(async ({ page, request }) => {
  folder = createFixtureDocumentRootCopy()
  await writeDocument(request, path.join(folder, 'first.md'), '# First document\n\nFirst independent body.\n')
  await writeDocument(request, path.join(folder, 'second.md'), '# Second document\n\nSecond independent body.\n')
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'first.md' })
  await page.getByRole('button', { name: 'Expand project', exact: true }).click()
  await page.getByRole('button', { name: 'Expand note', exact: true }).click()
})

test.afterEach(() => removeFixtureDocumentRootCopy(folder))

test('@smoke rich document tabs display and save independent bodies', async ({ page, request }) => {
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  await expect(editor).toContainText('First independent body.')
  await page.getByRole('button', { name: 'second.md', exact: true }).click()
  await expect(editor).toContainText('Second independent body.')
  await expect(editor).not.toContainText('First independent body.')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' Rich edit probe.')
  await page.getByRole('tab', { name: 'first.md', exact: true }).click()
  await expect(editor).toContainText('First independent body.')
  await expect.poll(() => readDocument(request, path.join(folder, 'second.md'))).toContain('Rich edit probe.')
  expect(await readDocument(request, path.join(folder, 'first.md'))).not.toContain('Rich edit probe.')
  await page.getByRole('tab', { name: 'second.md', exact: true }).click()
  await expect(editor).toContainText('Second independent body.')
  await expect(editor).toContainText('Rich edit probe.')
})

test('@smoke document tabs save source edits before switching and closing', async ({ page, request }) => {
  await page.getByRole('button', { name: 'alpha-project.md', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'alpha-project.md', exact: true })).toBeVisible()
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeVisible()
  await triggerMenuCommand(page, 'edit-toggle-raw-editor')
  const editor = page.locator('.cm-content')
  await expect(editor).toBeVisible()
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText('\n\nDocument tab save probe.\n')
  await page.getByRole('button', { name: 'note-b.md', exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await expect.poll(() => readDocument(request, path.join(folder, 'project/alpha-project.md'))).toContain('Document tab save probe.')
  await page.getByRole('button', { name: 'Close tab note-b.md', exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(1)
  await expect(page.getByRole('tab', { name: 'alpha-project.md', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('@smoke generic creation keeps Markdown in a pathless draft', async ({ page, request }) => {
  const before = await (await request.get('/api/documents/list', { params: { path: folder } })).json()
  await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
  await expect(page.getByRole('tab', { name: 'Untitled document', exact: true })).toBeVisible()
  const editor = page.locator('.bn-editor[contenteditable="true"]:visible')
  await editor.click()
  await page.keyboard.insertText('First edit in a plain draft.')
  await page.getByRole('button', { name: 'Close tab Untitled document', exact: true }).click()
  expect(await (await request.get('/api/documents/list', { params: { path: folder } })).json()).toEqual(before)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ink:browser-drafts:v1'))).toContain('First edit in a plain draft.')
})

test('@smoke sidebar and keyboard creation keep existing files and distinct drafts', async ({ page, request }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'first.md', exact: true })).toBeVisible()
  const before = await (await request.get('/api/documents/list', { params: { path: folder } })).json()
  await page.locator('.app__sidebar').getByRole('button', { name: 'New document', exact: true }).click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Untitled document')
  await page.locator('.bn-editor[contenteditable="true"]:visible').click()
  await page.keyboard.insertText('Independent draft body.')
  await page.keyboard.press('ControlOrMeta+n')
  await expect(page.getByRole('tab')).toHaveCount(3)
  await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).not.toContainText('Independent draft body.')
  await page.getByRole('tab', { name: 'first.md', exact: true }).click()
  await expect(page.locator('.bn-editor[contenteditable="true"]:visible')).toContainText('First independent body.')
  expect(await readDocument(request, path.join(folder, 'first.md'))).toContain('First independent body.')
  expect(await (await request.get('/api/documents/list', { params: { path: folder } })).json()).toEqual(before)
})

test('@smoke filename search opens a document and deletion preserves another tab', async ({ page, request }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search files', exact: true }).fill('second')
  await expect(page.getByRole('button', { name: 'first.md', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'second.md', exact: true }).click()
  await page.getByRole('button', { name: 'Document actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete file…' }).click()
  await page.getByTestId('confirm-delete-btn').click()
  await expect.poll(() => documentExists(request, path.join(folder, 'second.md'))).toBe(false)
  await expect(page.getByRole('tab')).toHaveCount(1)
  await expect(page.getByRole('tab', { name: 'first.md', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('First independent body.')
})

test('@smoke recovery creates a separate document and preserves the original source', async ({ page, request }) => {
  const originalPath = path.join(folder, 'first.md')
  const original = await readDocument(request, originalPath)
  const draft = '# Recovered draft\n\nUnsaved edit before restart.\n'
  await page.addInitScript(({ path, content }) => {
    localStorage.setItem(`markdown-editor:draft:${encodeURIComponent(path)}`, JSON.stringify({ path, content, updatedAt: Date.now() }))
  }, { path: originalPath, content: draft })
  await page.reload()
  await page.getByRole('button', { name: 'Recover copies', exact: true }).click()
  const recovered = page.getByRole('tab', { name: /first-recovered-/ })
  await expect(recovered).toBeVisible()
  const filename = (await recovered.innerText()).trim()
  expect(await readDocument(request, path.join(folder, filename))).toBe(draft)
  expect(await readDocument(request, originalPath)).toBe(original)
})

test('@smoke external files retain existing tabs and save to their own directory', async ({ page, request }) => {
  const externalFolder = createFixtureDocumentRootCopy()
  const externalPath = path.join(externalFolder, 'external.md')
  await writeDocument(request, externalPath, '# External\n\nOutside the selected folder.\n')
  try {
    const originalLocations = await page.evaluate(() => window.__TAURI_INTERNALS__?.invoke('load_document_locations'))
    await page.getByRole('button', { name: 'first.md', exact: true }).click()
    await page.evaluate(({ externalPath }) => {
      const handlers = window.__mockHandlers
      if (!handlers) throw new Error('Fixture handlers missing')
      handlers['plugin:dialog|open'] = () => externalPath
      const bridge = window.__TAURI_INTERNALS__
      if (bridge) {
        const invoke = bridge.invoke
        bridge.invoke = async (command, args) => command === 'check_document_root_exists'
          ? true
          : invoke(command, args)
      }
    }, { externalPath })
    await page.evaluate(() => window.__inkTest?.dispatchBrowserMenuCommand?.('file-open-document'))
    await expect(page.getByRole('tab')).toHaveCount(2)
    await expect(page.getByRole('tab', { name: 'external.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    expect(await page.evaluate(() => window.__TAURI_INTERNALS__?.invoke('load_document_locations'))).toEqual(originalLocations)
    await expect(page.getByRole('button', { name: 'external.md', exact: true })).toHaveCount(0)
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('\nExternal scope save probe.\n')
    await page.getByRole('tab', { name: 'first.md', exact: true }).click()
    await expect.poll(() => readDocument(request, externalPath)).toContain('External scope save probe.')
    expect(await readDocument(request, path.join(folder, 'first.md'))).not.toContain('External scope save probe.')
    await page.getByRole('tab', { name: 'external.md', exact: true }).click()
    await triggerMenuCommand(page, 'file-rename')
    await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('external-renamed')
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'external-renamed.md', exact: true })).toBeVisible()
    await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    const richEditor = page.locator('.bn-editor[contenteditable="true"]')
    await expect(richEditor).toBeVisible()
    await richEditor.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('Saved after external rename.')
    await page.getByRole('tab', { name: 'first.md', exact: true }).click()
    await expect.poll(() => readDocument(request, path.join(externalFolder, 'external-renamed.md'))).toContain('Saved after external rename.')
  } finally { removeFixtureDocumentRootCopy(externalFolder) }
})


test('@smoke quick open and full text search use file results without legacy types', async ({ page }) => {
  await triggerMenuCommand(page, 'file-quick-open')
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search files').fill('first')
  await palette.getByText('first.md', { exact: true }).click()
  await expect(page.getByRole('tab', { name: 'first.md', exact: true })).toBeVisible()
  await triggerMenuCommand(page, 'edit-find-in-folder')
  await expect(page.getByRole('button', { name: 'Close search', exact: true })).toBeVisible()
  await page.getByPlaceholder('Search files', { exact: true }).last().fill('Second independent body')
  const result = page.getByRole('option').filter({ hasText: 'second.md' })
  await expect(result).toContainText('Second independent body')
  await result.click()
  await expect(page.getByRole('tab')).toHaveCount(2)
  await expect(page.getByRole('tab', { name: 'second.md', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('@smoke pulling a changed document refreshes its body without closing another tab', async ({ page, request }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  await page.getByRole('button', { name: 'second.md', exact: true }).click()
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Second independent body')
  await writeDocument(request, path.join(folder, 'second.md'), '# Updated remotely\n\nPulled document content.\n')
  await page.evaluate(() => {
    const handlers = window.__mockHandlers
    if (!handlers) throw new Error('Fixture handlers missing')
    handlers.git_pull = () => ({ status: 'updated', message: 'Updated', updatedFiles: ['second.md'], conflictFiles: [] })
  })
  await triggerMenuCommand(page, 'git-pull')
  await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText('Pulled document content')
  await expect(page.getByRole('tab')).toHaveCount(2)
})

test('@smoke topbar mode controls preserve edits and background-tab rename targets the correct file', async ({ page, request }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'first.md', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'second.md', exact: true }).click()
  const topbar = page.locator('.document-tabs')
  await expect(page.locator('.breadcrumb-bar')).toHaveCount(0)
  await topbar.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText('\nTopbar save probe.\n')
  await topbar.getByRole('button', { name: 'Return to the editor', exact: true }).click()
  await expect(page.locator('.bn-editor')).toContainText('Topbar save probe.')
  await page.getByRole('tab', { name: 'first.md', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
  await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('renamed-first')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'renamed-first.md', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'second.md', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => readDocument(request, path.join(folder, 'second.md'))).toContain('Topbar save probe.')
  expect(await readDocument(request, path.join(folder, 'renamed-first.md'))).toContain('# First document')
})

test('compact topbar keeps actions reachable at narrow widths and previews title rename', async ({ page }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  for (const width of [1440, 1024, 800, 480]) {
    await page.setViewportSize({ width, height: 900 })
    const barBounds = await page.locator('.document-tabs').boundingBox()
    if (!barBounds) throw new Error('Document tab bar could not be measured')
    expect(barBounds.height).toBeLessThanOrEqual(42)
    const actions = page.locator('.document-tabs__actions')
    await expect(actions.getByRole('button', { name: 'Document actions' })).toBeVisible()
    const bounds = await actions.boundingBox()
    expect(bounds).not.toBeNull()
    if (!bounds) throw new Error('Document actions could not be measured')
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: test.info().outputPath(`topbar-${width}.png`) })
  }
  await page.getByRole('button', { name: 'Document actions' }).click()
  await page.getByRole('menuitem', { name: 'Rename the file to match the title' }).click()
  await expect(page.getByRole('textbox', { name: 'Filename' })).toHaveValue('first-document')
  await expect(page.getByText('New filename: first-document.md')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'first.md', exact: true })).toBeVisible()
})


test('@smoke renaming the active document keeps its editor open and saves to the new path', async ({ page, request }) => {
  await page.getByRole('button', { name: 'first.md', exact: true }).click()
  const editor = page.locator('.bn-editor[contenteditable="true"]')
  await expect(editor).toContainText('First independent body.')
  await page.getByRole('button', { name: 'Document actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Rename filename', exact: true }).click()
  await page.getByRole('textbox', { name: 'Filename', exact: true }).fill('renamed-first')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'renamed-first.md', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(editor).toContainText('First independent body.')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.insertText(' After rename.')
  await page.getByRole('button', { name: 'Close tab renamed-first.md', exact: true }).click()
  await expect.poll(() => readDocument(request, path.join(folder, 'renamed-first.md'))).toContain('After rename.')
  expect(await documentExists(request, path.join(folder, 'first.md'))).toBe(false)
})


test('@smoke document delete command accepts current vocabulary and rejects the retired command', async ({ request }) => {
  const filePath = path.join(folder, 'delete-contract.md')
  const original = '# Delete contract\n\nPreserve until the current command is used.\n'
  await writeDocument(request, filePath, original)
  const retired = await request.post('/api/documents/command', {
    data: { cmd: 'delete_note', args: { path: filePath } },
  })
  expect(retired.status()).toBe(404)
  expect(await readDocument(request, filePath)).toBe(original)
  const current = await request.post('/api/documents/command', {
    data: { cmd: 'delete_document', args: { path: filePath } },
  })
  expect(current.ok()).toBe(true)
  expect(await documentExists(request, filePath)).toBe(false)
})


test('@smoke folder context creation uses document vocabulary and keeps the selected directory', async ({ page, request }) => {
  await page.getByTestId('folder-row:project').click({ button: 'right' })
  await page.getByTestId('folder-context-menu').getByRole('button', { name: 'New document', exact: true }).click()
  const tab = page.getByRole('tab')
  await expect(tab).toHaveCount(1)
  const filename = (await tab.innerText()).trim()
  expect(filename).toMatch(/^untitled-document-\d+(?:-\d+)?\.md$/)
  await expect.poll(() => documentExists(request, path.join(folder, 'project', filename))).toBe(true)
  expect(await readDocument(request, path.join(folder, 'project', filename))).toBe('')
  expect(await documentExists(request, path.join(folder, filename))).toBe(false)
})

test('document tabs retain independent reading positions in rich and source modes', async ({ page, request }) => {
  test.setTimeout(60_000)
  for (const name of ['scroll-a', 'scroll-b']) {
    await writeDocument(request, path.join(folder, `${name}.md`), `# ${name}\n\n${Array.from({ length: 120 }, (_, index) => `Paragraph ${index} for ${name}.\n`).join('\n')}`)
  }
  // Reopen the fixture so both newly written documents are indexed.
  await openFixtureDocumentRootDesktopHarness(page, folder, { expectedReadyTitle: 'first.md' })
  await page.getByRole('button', { name: 'scroll-a.md', exact: true }).click()
  await expect(page.locator('.bn-editor:visible')).toContainText('Paragraph 119')
  await page.getByRole('button', { name: 'scroll-b.md', exact: true }).click()
  await expect(page.locator('.bn-editor:visible')).toContainText('Paragraph 119')
  for (const source of [false, true]) {
    if (source) await triggerMenuCommand(page, 'edit-toggle-raw-editor')
    const scroll = page.locator(source ? '.cm-scroller:visible' : '.editor-scroll-area:visible')
    await expect(scroll).toBeVisible()
    await scroll.hover()
    const secondPosition = await scroll.evaluate(element => element.scrollTop) + 750
    await page.mouse.wheel(0, 750)
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBe(secondPosition)
    await page.getByRole('tab', { name: 'scroll-a.md', exact: true }).click()
    await expect(page.locator(source ? '.cm-content:visible' : '.bn-editor:visible')).toContainText('scroll-a')
    await scroll.hover()
    const firstPosition = await scroll.evaluate(element => element.scrollTop) + 350
    await page.mouse.wheel(0, 350)
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBe(firstPosition)
    await page.getByRole('tab', { name: 'scroll-b.md', exact: true }).click()
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBe(secondPosition)
    await page.getByRole('tab', { name: 'scroll-a.md', exact: true }).click()
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBe(firstPosition)
    await page.getByRole('tab', { name: 'scroll-b.md', exact: true }).click()
  }
})
