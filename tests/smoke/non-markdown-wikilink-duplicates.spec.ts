import { test, expect, type Page } from '@playwright/test'
import { openFixtureDocument } from '../helpers/fixtureDocumentNavigation'
import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import path from 'node:path'
import {
  createFixtureDocumentRootCopy,
  openFixtureDocumentRootDesktopHarness,
  removeFixtureDocumentRootCopy,
} from '../helpers/fixtureDocumentRoot'

const SOURCE_TITLE = 'Duplicate Attachment Links'
const SOURCE_RELATIVE_PATH = path.join('b', 'note.md')
const YAML_TARGET = path.join('b', 'file.yml')
const YAML_MARKER = 'selected-folder: b'

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles

function writeDuplicateLinkFixture(files: FixtureDocumentFiles): void {
  files.createDirectory(files.resolvePath('a'))
  files.createDirectory(files.resolvePath('b'))
  files.write(files.resolvePath('a/file.yml'), 'selected-folder: a\n')
  files.write(files.resolvePath('b/file.yml'), `${YAML_MARKER}\n`)
  files.write(files.resolvePath(SOURCE_RELATIVE_PATH), `---
type: Note
---
# ${SOURCE_TITLE}

- YAML: [[b/file.yml|b/file.yml]]
`)
}

function buildFileEntry(files: FixtureDocumentFiles, relativePath: string) {
  const filePath = files.resolvePath(relativePath)
  const filename = path.basename(filePath)
  return {
    path: filePath,
    filename,
    title: filename,
    isA: null,
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: Date.now(),
    createdAt: null,
    fileSize: files.size(filePath),
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: false,
    fileKind: 'text',
  }
}

async function includeNonMarkdownEntries(page: Page, files: FixtureDocumentFiles): Promise<void> {
  const duplicateEntries = [
    buildFileEntry(files, path.join('a', 'file.yml')),
    buildFileEntry(files, YAML_TARGET),
  ]
  await page.route('**/api/documents/list*', async (route) => {
    const response = await route.fetch()
    const entries = await response.json()
    if (!Array.isArray(entries)) {
      await route.fulfill({ response })
      return
    }

    const existingPaths = new Set(entries.map((entry) => entry?.path).filter(Boolean))
    const nextEntries = [
      ...entries,
      ...duplicateEntries.filter((entry) => !existingPaths.has(entry.path)),
    ]
    await route.fulfill({ response, json: nextEntries })
  })
}

async function readRawEditorContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    const host = document.querySelector('.cm-content')
    if (!host) return ''

    type CodeMirrorHost = Element & {
      cmTile?: {
        view?: {
          state: { doc: { toString(): string } }
        }
      }
    }

    return (host as CodeMirrorHost).cmTile?.view?.state.doc.toString() ?? host.textContent ?? ''
  })
}

test.describe('non-Markdown duplicate wikilinks', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
    fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
    writeDuplicateLinkFixture(fixtureFiles)
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('full-path wikilinks open the matching non-Markdown duplicate', async ({ page }) => {
    await includeNonMarkdownEntries(page, fixtureFiles)
    await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot, { expectedReadyTitle: SOURCE_TITLE })

    await openFixtureDocument(page, tempDocumentRoot, SOURCE_TITLE)
    const link = page.locator('.bn-editor [data-target="b/file.yml|b/file.yml"]').first()
    await expect(link).toBeVisible({ timeout: 5_000 })

    await link.click({ modifiers: ['Meta'] })

    await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible({ timeout: 5_000 })
    await expect.poll(() => readRawEditorContent(page)).toContain(YAML_MARKER)
  })
})
