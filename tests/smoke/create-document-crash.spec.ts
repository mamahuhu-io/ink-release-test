import { expect, test } from '@playwright/test'
import { createPlainDocument, openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

for (const method of ['mouse', 'keyboard'] as const) {
  test(`creating a document with the ${method} leaves the editor usable`, async ({ page, request }) => {
    directory = await openDocumentFixture(page)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (method === 'mouse') await createPlainDocument(page)
    else await page.keyboard.press('ControlOrMeta+n')
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab).toHaveText(/^untitled-document-\d+(?:-\d+)?\.md$/)
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toBeFocused()
    await page.keyboard.type('Editable after creation.')
    const filename = (await tab.innerText()).trim()
    await expect.poll(() => readDocumentSource(request, directory, filename)).toContain('Editable after creation.')
    expect(errors).toEqual([])
  })
}
