import path from 'node:path'
import { expect, test } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

test('@smoke raw edits survive switching documents and returning to rich editing', async ({ page, request }) => {
  const directory = createFixtureDocumentRootCopy()
  const first = path.join(directory, 'raw-alpha.md')
  const second = path.join(directory, 'raw-beta.md')
  const source = '---\ntitle: User Chosen Title\ncustom: untouched\n---\n# Alpha\n\nOriginal body.\n'
  try {
    await request.post('/api/documents/save', { data: { path: first, content: source } })
    await request.post('/api/documents/save', { data: { path: second, content: '# Beta\n\nSecond body.\n' } })
    await openFixtureDocumentRootDesktopHarness(page, directory)
    await page.getByRole('button', { name: 'raw-alpha.md', exact: true }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.insertText(`${source}\nRaw saved paragraph.\n`)
    await expect.poll(() => request.get('/api/documents/content', { params: { path: first } })
      .then(response => response.json()).then(result => result.content)).toBe(`${source}\nRaw saved paragraph.\n`)
    await page.getByRole('button', { name: 'raw-beta.md', exact: true }).click()
    await page.getByRole('button', { name: 'Return to the editor', exact: true }).click()
    await page.getByRole('button', { name: 'raw-alpha.md', exact: true }).click()
    const editor = page.getByRole('application', { name: 'Rich text editor' }).getByRole('textbox')
    await expect(editor).toContainText('Raw saved paragraph.')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.insertText('Rich follow-up paragraph.')
    await page.getByRole('button', { name: 'Close tab raw-alpha.md', exact: true }).click()
    await expect.poll(() => request.get('/api/documents/content', { params: { path: first } })
      .then(response => response.json()).then(result => result.content)).toContain('Rich follow-up paragraph.')
    const saved = await request.get('/api/documents/content', { params: { path: first } }).then(response => response.json())
    expect(saved.content).toContain('Raw saved paragraph.')
    expect(saved.content).toContain('title: User Chosen Title\ncustom: untouched')
  } finally {
    removeFixtureDocumentRootCopy(directory)
  }
})
