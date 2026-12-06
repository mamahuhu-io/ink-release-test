import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'
import { executeCommand, openCommandPalette } from './helpers'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles

function untitledNotesInProject(): string[] {
  const projectDir = path.join(tempDocumentRoot, 'project')
  return fixtureFiles.listDirectory(projectDir).filter((name) => /^untitled-document-\d+(?:-\d+)?\.md$/.test(name))
}

test.beforeEach(async ({ page }) => {
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot, {
    folders: [{ children: [], name: 'project', path: 'project' }],
  })
  await expect(page.getByTestId('folder-row:project')).toBeVisible({ timeout: 5_000 })
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('creates new notes inside the targeted folder @smoke', async ({ page }) => {
  await page.getByTestId('folder-row:project').click({ button: 'right' })
  await page.getByTestId('create-document-in-folder-menu-item').click()

  await expect.poll(untitledNotesInProject, { timeout: 5_000 }).toHaveLength(1)

  await page.getByTestId('folder-row:project').click()
  await openCommandPalette(page)
  await executeCommand(page, 'Create new document in current folder')

  await expect.poll(untitledNotesInProject, { timeout: 5_000 }).toHaveLength(2)
  for (const filename of untitledNotesInProject()) {
    expect(fixtureFiles.read(fixtureFiles.resolvePath(path.join('project', filename)))).not.toContain('type: Note')
  }
})
