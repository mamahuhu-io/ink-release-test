import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { expect, test, type Page } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const FIND_SHORTCUT = process.platform === 'darwin' ? 'Meta+F' : 'Control+F'

let tempDocumentRoot: string

async function getRawEditorDoc(page: Page): Promise<string> {
  return page.evaluate(() => {
    const host = document.querySelector('[data-testid="raw-editor-codemirror"]') as (HTMLElement & {
      __cmView?: { state: { doc: { toString(): string } } }
    }) | null
    if (!host?.__cmView) {
      throw new Error('Raw editor CodeMirror view is not mounted')
    }
    return host.__cmView.state.doc.toString()
  })
}

test.describe('editor find and replace', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(60_000)
    tempDocumentRoot = createFixtureDocumentRootCopy()
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
    await page.setViewportSize({ width: 1600, height: 900 })
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('Cmd+F preserves rich mode and explicitly switches to source for regex replacement @smoke', async ({ page }) => {
    await openFixtureDocument(page, tempDocumentRoot, 'Note B')
    await page.locator('.bn-editor').click()

    await page.keyboard.press(FIND_SHORTCUT)

    await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(0)
    await expect(page.getByTestId('editor-find-scope-label')).toContainText('Find in rendered text')
    await expect(page.getByTestId('raw-editor-find-input')).toBeFocused()

    await page.getByRole('button', { name: 'Use regular expression' }).click()
    const findInput = page.getByTestId('raw-editor-find-input')
    await findInput.pressSequentially('Note ([BC])')
    await expect(findInput).toBeFocused()
    await expect(findInput).toHaveValue('Note ([BC])')
    // Rich search excludes the atomic wikilink; source search includes its token.
    await expect(page.getByTestId('raw-editor-find-count')).toContainText('1 / 2')

    await page.getByRole('button', { name: 'Replace in source…', exact: true }).click()
    await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible()
    await expect(page.getByTestId('editor-find-scope-label')).toContainText('Find in source')
    await expect(findInput).toHaveValue('Note ([BC])')
    await expect(page.getByRole('button', { name: 'Use regular expression' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('raw-editor-find-count')).toContainText('1 / 3')

    await page.getByTestId('raw-editor-replace-input').fill('Entry $1')
    await page.getByRole('button', { name: 'Replace', exact: true }).click()

    await expect.poll(() => getRawEditorDoc(page)).toContain('# Entry B')

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('raw-editor-find-bar')).toHaveCount(0)
    await expect(page.locator('.cm-content')).toBeFocused()
  })
})
