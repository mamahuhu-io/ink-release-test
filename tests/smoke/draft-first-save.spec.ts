import { test, expect } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

test('@smoke first save preserves portable angle and reference resource links', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const target = `${folder}/portable.md`
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64')
  const source = '# Portable source\n\n![Preview](<attachments/portable.png>)\n\n[Download][preview]\n\n[preview]: <attachments/portable.png> "Original asset"'
  try {
    mkdirSync(`${folder}/attachments`, { recursive: true })
    writeFileSync(`${folder}/attachments/portable.png`, image)
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content:visible').click()
    await page.keyboard.insertText(source)
    page.once('dialog', dialog => dialog.accept(target))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('tab', { name: 'portable.md', exact: true })).toBeVisible()
    expect(readFileSync(target, 'utf8')).toBe(source)
    expect(readFileSync(`${folder}/attachments/portable.png`)).toEqual(image)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('@smoke a draft saves into the chosen file and keeps its editor for subsequent edits', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const path = `${folder}/first-save.md`
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    const source = page.locator('.cm-content:visible')
    await source.click()
    await page.keyboard.insertText('# Saved draft\n\nExact source body.')
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)
    const editor = await source.elementHandle()
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'Saved draft', exact: true })).toBeVisible()
    page.once('dialog', dialog => dialog.accept(path))
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('tab', { name: 'first-save.md', exact: true })).toBeVisible()
    await expect.poll(async () => (await (await request.get('/api/documents/content', { params: { path } })).json()).content).toContain('Exact source body.')
    expect(await source.evaluate((node, previous) => node === previous, editor)).toBe(true)
    expect(before).toBeTruthy()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)).toBe(before)
    await source.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('\n\nAfter binding.')
    await triggerMenuCommand(page, 'file-save')
    await expect.poll(async () => (await (await request.get('/api/documents/content', { params: { path } })).json()).content).toContain('After binding.')
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ink:browser-drafts:v1') ?? '[]').length)).toBe(0)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('@smoke manual saving remains available while draft backups fail', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  const path = `${folder}/backup-recovery.md`
  const content = '# Backup recovery\n\nLatest unbacked source.'
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.evaluate(() => {
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'ink:browser-drafts:v1' && JSON.parse(value).some((item: { source: { content: string } }) => item.source.content.includes('Latest unbacked source.'))) {
          original.call(sessionStorage, 'qa-backup-failed', 'true')
          throw new Error('simulated backup unavailable')
        }
        original.call(this, key, value)
      }
    })
    const source = page.locator('.cm-content:visible')
    await source.click()
    await page.keyboard.insertText(content)
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('qa-backup-failed'))).toBe('true')
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(source.locator('.cm-line')).toHaveText(content.split('\n'))
    page.once('dialog', dialog => dialog.accept(path))
    await triggerMenuCommand(page, 'file-save')
    await expect(page.getByRole('tab', { name: 'backup-recovery.md', exact: true })).toBeVisible()
    await expect.poll(async () => (await (await request.get('/api/documents/content', { params: { path } })).json()).content).toBe(content)
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null')?.active)).toBe(id)
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ink:browser-drafts:v1') ?? '[]').length)).toBe(0)
  } finally { removeFixtureDocumentRootCopy(folder) }
})
