import { expect, test } from '@playwright/test'
import { openDocumentFixture, readDocumentSource, removeFixtureDocumentRootCopy } from '../helpers/currentDocumentFlows'

let directory: string
test.afterEach(() => { if (directory) removeFixtureDocumentRootCopy(directory) })

test('keyboard-created documents remain plain Markdown', async ({ page, request }) => {
  directory = await openDocumentFixture(page)
  await page.keyboard.press('ControlOrMeta+n')
  const tab = page.getByRole('tab', { selected: true })
  await expect(tab).toHaveText(/^untitled-document-\d+(?:-\d+)?\.md$/)
  const filename = (await tab.innerText()).trim()
  const source = await readDocumentSource(request, directory, filename)
  expect(source).not.toMatch(/^(type|status|title):/im)
  expect(source).not.toContain('---')
})
