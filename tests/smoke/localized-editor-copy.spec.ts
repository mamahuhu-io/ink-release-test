import { expect, test } from '@playwright/test'
import { initializeFixtureDocuments } from '../helpers/fixtureDocumentInit'

test.use({ locale: 'fr-FR' })

test('a new rich-text draft shows the editor hint in the UI language', async ({ page }) => {
  test.setTimeout(45_000)
  await page.addInitScript(initializeFixtureDocuments, {
    dismissedKey: 'ink:claude-code-onboarding-dismissed',
    fixtureFolders: [],
    fixtureInstalledAiAgents: [],
    initialIsGitRepo: false,
    resolvedDocumentRootPath: '',
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Nouveau document', exact: true }).click({ timeout: 30_000 })

  const draft = page.getByTestId(/^draft-editor-/)
  const emptyParagraph = draft.locator('.bn-inline-content:has(> .ProseMirror-trailingBreak:only-child)')
  await expect(emptyParagraph).toBeVisible()
  await expect.poll(() => emptyParagraph.evaluate(element => getComputedStyle(element, '::before').content))
    .toBe(JSON.stringify('Saisissez du texte ou tapez « / » pour afficher les commandes'))
})
