import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

test('@smoke drafts preserve source and rich buffers across switching and reload without user files', async ({ page, request }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const before = await (await request.get('/api/documents/list', { params: { path: folder } })).json()
    await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    const source = page.locator('.cm-content:visible')
    await source.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText('#   Draft One\n\nFirst source buffer.')
    await triggerMenuCommand(page, 'file-new-document')
    const rich = page.locator('.bn-editor[contenteditable="true"]:visible')
    await rich.click()
    await page.keyboard.insertText('Second rich buffer.')
    await page.getByRole('tab', { name: 'Draft One', exact: true }).click()
    await expect(source).toContainText('First source buffer.')
    await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
    await expect(rich).toContainText('First source buffer.')
    page.once('dialog', dialog => dialog.dismiss())
    await triggerMenuCommand(page, 'file-save')
    await expect.poll(() => page.evaluate(() => localStorage.getItem('ink:browser-drafts:v1'))).toContain('#   Draft One')
    await page.getByRole('tab', { name: 'Untitled document', exact: true }).click()
    await expect(rich).toContainText('Second rich buffer.')
    page.once('dialog', dialog => dialog.dismiss())
    await triggerMenuCommand(page, 'file-save')
    await expect.poll(() => page.evaluate(() => localStorage.getItem('ink:browser-drafts:v1'))).toContain('Second rich buffer.')
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Draft One', exact: true })).toBeVisible()
    await expect(rich).toContainText('Second rich buffer.')
    expect(await (await request.get('/api/documents/list', { params: { path: folder } })).json()).toEqual(before)
  } finally { removeFixtureDocumentRootCopy(folder) }
})


async function createRecoveryDraft(page: Page, content: string) {
  await page.locator('.document-tabs').getByRole('button', { name: 'New document' }).click()
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await page.locator('.cm-content:visible').click()
  await page.keyboard.insertText(content)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ink:browser-drafts:v1') ?? '[]').map((item: { source: { content: string } }) => item.source.content))).toContain(content)
}

test('renderer restart restores tab order and active draft despite reordered backend snapshots', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    const contents = ['# Recovery One\n\nFirst  source.', '# Recovery Two\n\n中文 source.', '# Recovery Three\n\nThird source.']
    for (const content of contents) await createRecoveryDraft(page, content)
    await page.getByRole('tab', { name: 'Recovery Two', exact: true }).click()
    const session = await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null'))
    expect(session.order).toHaveLength(3)
    await page.addInitScript(() => {
      const key = 'ink:browser-drafts:v1'
      localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key) ?? '[]').reverse()))
    })
    await page.reload()
    await expect(page.getByRole('tab')).toHaveText(['Recovery One', 'Recovery Two', 'Recovery Three'])
    await expect(page.getByRole('tab', { name: 'Recovery Two', exact: true })).toHaveAttribute('aria-selected', 'true')
    for (const [index, name] of ['Recovery One', 'Recovery Two', 'Recovery Three'].entries()) {
      await page.getByRole('tab', { name, exact: true }).click()
      const raw = page.getByRole('button', { name: 'Open the raw editor', exact: true })
      if (await raw.isVisible()) await raw.click()
      await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(contents[index].split('\n'))
    }
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ink:draft-session:v1') ?? 'null').order)).toEqual(session.order)
  } finally { removeFixtureDocumentRootCopy(folder) }
})

test('a failed backup keeps visible source and a later edit retries before renderer restart', async ({ page }) => {
  const folder = createFixtureDocumentRootCopy()
  const original = '# Retry draft\n\nCommitted source.'
  const latest = `${original} Latest unbacked edit.`
  try {
    await openFixtureDocumentRootDesktopHarness(page, folder)
    await createRecoveryDraft(page, original)
    await page.evaluate(() => {
      sessionStorage.setItem('qa-block-backup', 'true')
      const setItem = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'ink:browser-drafts:v1' && sessionStorage.getItem('qa-block-backup') === 'true') {
          setItem.call(sessionStorage, 'qa-backup-failed', 'true')
          throw new Error('simulated recovery backup failure')
        }
        setItem.call(this, key, value)
      }
    })
    await page.locator('.cm-content:visible').click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText(' Latest unbacked edit.')
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('qa-backup-failed'))).toBe('true')
    await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(latest.split('\n'))
    await page.evaluate(() => sessionStorage.removeItem('qa-block-backup'))
    await page.keyboard.insertText(' Retried.')
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ink:browser-drafts:v1') ?? '[]').map((item: { source: { content: string } }) => item.source.content))).toContain(`${latest} Retried.`)
    await page.reload()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await expect(page.locator('.cm-content:visible .cm-line')).toHaveText(`${latest} Retried.`.split('\n'))
  } finally { removeFixtureDocumentRootCopy(folder) }
})
