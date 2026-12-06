import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { triggerMenuCommand } from './testBridge'

const source = '# Link draft\n\n[[created-topic|Create target]]'

async function createLinkedDraft(page: Page, markdown: string) {
  await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content:visible').click()
  await page.keyboard.insertText(markdown)
  await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)
  expect(id).toEqual(expect.any(String))
  return id
}

async function followLink(page: Page, label: string) {
  const link = page.locator('.bn-editor .wikilink').filter({ hasText: label })
  await expect(link).toBeVisible()
  await link.click({ modifiers: ['Meta'] })
}

async function verifyOriginalDraft(page: Page, markdown: string, id: string) {
  const tab = page.getByRole('tab', { name: 'Link draft', exact: true })
  await expect(tab).toHaveCount(1)
  await tab.click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(markdown.split('\n'))
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)).toBe(id)
}

test('@smoke an explicit missing wikilink creates at the selected root and returns to the same draft', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await openFixtureDocument(page, folder, 'Alpha Project')
    const id = await createLinkedDraft(page, source)
    await followLink(page, 'Create target')
    await expect.poll(() => existsSync(`${folder}/created-topic.md`)).toBe(true)
    await expect(page.getByRole('tab', { name: 'created-topic.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    expect(existsSync(`${folder}/project/created-topic.md`)).toBe(false)
    await verifyOriginalDraft(page, source, id)
    expect(existsSync(`${folder}/Link draft.md`)).toBe(false)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('an existing wikilink target opens without changing either source', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const markdown = '# Link draft\n\n[[Alpha Project|Open known]]\n\nText  with spacing.'
  try {
    const original = readFileSync(`${folder}/project/alpha-project.md`, 'utf8')
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, markdown)
    await followLink(page, 'Open known')
    await expect(page.getByRole('tab', { name: 'alpha-project.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    await verifyOriginalDraft(page, markdown, id)
    expect(readFileSync(`${folder}/project/alpha-project.md`, 'utf8')).toBe(original)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('after removing the root, cancel preserves the draft and selection creates only in the chosen folder', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const chosen = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, source)
    await triggerMenuCommand(page, 'folder-remove')
    await page.evaluate(() => {
      if (!window.__mockHandlers) throw new Error('Fixture handlers unavailable')
      window.__mockHandlers['plugin:dialog|open'] = () => window.prompt('Choose target folder')
    })
    await page.route('**/api/documents/save', async route => {
      const data = route.request().postDataJSON()
      if (![folder, chosen].some(root => data.path.startsWith(`${root}/`))) {
        await route.abort()
        throw new Error('Unexpected write outside isolated fixture roots')
      }
      await route.continue()
    })
    page.once('dialog', dialog => dialog.dismiss())
    await followLink(page, 'Create target')
    expect(existsSync(`${folder}/created-topic.md`)).toBe(false)
    expect(existsSync(`${chosen}/created-topic.md`)).toBe(false)
    await expect(page.getByRole('tab', { name: 'Link draft', exact: true })).toHaveAttribute('aria-selected', 'true')
    page.once('dialog', dialog => dialog.accept(chosen))
    await followLink(page, 'Create target')
    await expect.poll(() => existsSync(`${chosen}/created-topic.md`)).toBe(true)
    await expect(page.getByRole('tab', { name: 'created-topic.md', exact: true })).toHaveAttribute('aria-selected', 'true')
    expect(existsSync(`${folder}/created-topic.md`)).toBe(false)
    expect(await page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({ selected_root: null, recent_folders: [] })
    await verifyOriginalDraft(page, source, id)
  } finally {
    removeFixtureDocumentRootCopy(folder)
    removeFixtureDocumentRootCopy(chosen)
  }
})

test('a failed linked-file write retains the original draft', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, source)
    await page.route('**/api/documents/save', route => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Linked write unavailable' }),
    }))
    await followLink(page, 'Create target')
    await expect(page.getByText('Could not create the document. Check the folder and try again.', { exact: true })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Link draft', exact: true })).toHaveAttribute('aria-selected', 'true')
    await verifyOriginalDraft(page, source, id)
    expect(existsSync(`${folder}/created-topic.md`)).toBe(false)
  } finally { removeFixtureDocumentRootCopy(folder) }
})


const qualifiedSource = '# Link draft\n\n[[new-subdir/topic|Nested target]]'

async function isolateQualifiedWrites(page: Page, root: string) {
  await page.route('**/api/documents/save', async route => {
    const data = route.request().postDataJSON()
    if (!data.path.startsWith(`${root}/`)) {
      await route.abort()
      throw new Error('Qualified target escaped the isolated fixture')
    }
    await route.continue()
  })
}

async function chooseQualifiedTarget(page: Page, target: string | null, createParent?: () => void) {
  const handled = page.waitForEvent('dialog').then(async dialog => {
    expect(dialog.message()).toContain('new-subdir/topic.md')
    expect(dialog.defaultValue()).toBe('new-subdir/topic.md')
    if (target) {
      createParent?.()
      await dialog.accept(target)
    } else await dialog.dismiss()
  })
  await Promise.all([handled, followLink(page, 'Nested target')])
}

test('a pathless qualified link uses explicit file selection and retains the source after cancel and creation', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const chosen = createFixtureDocumentRootCopy()
  const target = `${chosen}/new-subdir/topic.md`
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, qualifiedSource)
    await triggerMenuCommand(page, 'folder-remove')
    await isolateQualifiedWrites(page, chosen)
    await chooseQualifiedTarget(page, null)
    expect(existsSync(`${chosen}/new-subdir`)).toBe(false)
    // Simulate the user's New Folder action within the native save panel.
    await chooseQualifiedTarget(page, target, () => mkdirSync(`${chosen}/new-subdir`))
    await expect.poll(() => existsSync(target)).toBe(true)
    expect(readFileSync(target, 'utf8')).toBe('# Topic\n')
    expect(existsSync(`${chosen}/topic.md`)).toBe(false)
    expect(existsSync(`${folder}/new-subdir`)).toBe(false)
    expect(await page.evaluate(() => window.__mockHandlers?.load_document_locations())).toMatchObject({ selected_root: null, recent_folders: [] })
    await verifyOriginalDraft(page, qualifiedSource, id)
    await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
    await followLink(page, 'Nested target')
    await expect(page.getByRole('tab', { name: 'topic.md', exact: true })).toHaveAttribute('aria-selected', 'true')
  } finally {
    removeFixtureDocumentRootCopy(folder)
    removeFixtureDocumentRootCopy(chosen)
  }
})

test('a qualified link cannot replace an existing explicitly chosen file', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const chosen = createFixtureDocumentRootCopy()
  const target = `${chosen}/new-subdir/topic.md`
  try {
    mkdirSync(`${chosen}/new-subdir`)
    writeFileSync(target, '# Existing source\n')
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, qualifiedSource)
    await triggerMenuCommand(page, 'folder-remove')
    await isolateQualifiedWrites(page, chosen)
    await chooseQualifiedTarget(page, target)
    await expect(page.getByText('Cannot create "Topic" because "topic.md" already exists.', { exact: true })).toBeVisible()
    expect(readFileSync(target, 'utf8')).toBe('# Existing source\n')
    await expect(page.getByRole('tab', { name: 'Link draft', exact: true })).toHaveAttribute('aria-selected', 'true')
    await verifyOriginalDraft(page, qualifiedSource, id)
  } finally {
    removeFixtureDocumentRootCopy(folder)
    removeFixtureDocumentRootCopy(chosen)
  }
})

test('a qualified target write failure retains its pathless source', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    mkdirSync(`${folder}/new-subdir`)
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const id = await createLinkedDraft(page, qualifiedSource)
    await triggerMenuCommand(page, 'folder-remove')
    await page.route('**/api/documents/save', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Destination unavailable' }) }))
    await chooseQualifiedTarget(page, `${folder}/new-subdir/topic.md`)
    await expect(page.getByText('Could not create the document. Check the folder and try again.', { exact: true })).toBeVisible()
    await verifyOriginalDraft(page, qualifiedSource, id)
    expect(existsSync(`${folder}/new-subdir/topic.md`)).toBe(false)
  } finally { removeFixtureDocumentRootCopy(folder) }
})
