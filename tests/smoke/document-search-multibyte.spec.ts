import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles
const CHINESE_CRLF_CONTENT = '\r\n\r\n# 上海复盘\r\n\r\n| 指标 | 值 |\r\n| --- | --- |\r\n| 收入 | 增长 |\r\n\r\n正文包含中文字符。'

async function searchDocumentContents(page: Page, query: string, filename: string) {
  await triggerMenuCommand(page, 'edit-find-in-folder')
  await expect(page.getByRole('button', { name: 'Close search', exact: true })).toBeVisible()
  const search = page.locator('input:focus')
  await expect(search).toHaveAttribute('placeholder', 'Search files')
  await search.fill(query)
  const result = page.getByRole('listbox', { name: 'Search results', exact: true }).getByText(filename, { exact: true })
  await expect(result).toBeVisible()
  await result.click()
  await expect(page.getByRole('tab', { name: filename, exact: true })).toHaveAttribute('aria-selected', 'true')
}

test.describe('Multibyte document search', () => {
  test.beforeEach(async ({ page }) => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
    fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
    const directory = fixtureFiles.resolvePath('note')
    fixtureFiles.createDirectory(directory)
    fixtureFiles.write(path.join(directory, 'multibyte-search-boundary.md'), [
      '# Multibyte Search Boundary',
      '',
      `${'한'.repeat(21)}aneedle after multibyte prefix`,
    ].join('\n'))
    fixtureFiles.write(path.join(directory, 'chinese-crlf-table.md'), CHINESE_CRLF_CONTENT)
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
  })

  test.afterEach(() => removeFixtureDocumentRootCopy(tempDocumentRoot))

  test('searching content near Korean text keeps the result openable @smoke', async ({ page }) => {
    await searchDocumentContents(page, 'needle', 'multibyte-search-boundary.md')
    await expect(page.locator('.bn-editor[contenteditable="true"]')).toContainText(`${'한'.repeat(21)}aneedle`)
  })

  test('opening CRLF Chinese table content keeps the document searchable @smoke', async ({ page }) => {
    await searchDocumentContents(page, '收入', 'chinese-crlf-table.md')
    const table = page.locator('.editor-content-wrapper table')
    await expect(table).toContainText('指标')
    await expect(table).toContainText('收入')
    await expect(table).toContainText('增长')
    expect(fixtureFiles.read(path.join(tempDocumentRoot, 'note/chinese-crlf-table.md'))).toBe(CHINESE_CRLF_CONTENT)
  })
})
