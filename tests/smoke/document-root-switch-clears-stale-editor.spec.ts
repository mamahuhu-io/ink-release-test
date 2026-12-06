import { test, expect, type Page } from '@playwright/test'

interface MockEntry {
  path: string
  filename: string
  title: string
  isA: string
  aliases: string[]
  belongsTo: string[]
  relatedTo: string[]
  status: string | null
  archived: boolean
  modifiedAt: number
  createdAt: number | null
  fileSize: number
  snippet: string
  wordCount: number
  relationships: Record<string, string[]>
  outgoingLinks: string[]
  properties: Record<string, unknown>
  template: null
  sort: null
}

interface SaveCall {
  path: string
  content: string
  selectedDocumentRootPath: string
}

interface SmokeDocumentRootData {
  contentByPath: Record<string, string>
  entriesByDocumentRootPath: Record<string, MockEntry[]>
  personalDocumentRootPath: string
  workDocumentRootPath: string
}

interface CodeMirrorView {
  state: { doc: { length: number } }
  dispatch: (transaction: { changes: { from: number; to: number; insert: string } }) => void
}

interface CodeMirrorElement extends Element {
  cmTile?: { view?: CodeMirrorView }
}

type MockHandler = (args?: Record<string, unknown>) => unknown

function makeEntry(documentRootPath: string, filename: string, title: string): MockEntry {
  return {
    path: `${documentRootPath}/${filename}`,
    filename,
    title,
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 1_700_000_000,
    createdAt: null,
    fileSize: 128,
    snippet: `${title} body`,
    wordCount: 4,
    relationships: {},
    outgoingLinks: [],
    properties: {},
    template: null,
    sort: null,
  }
}

function buildSmokeDocumentRootData(): SmokeDocumentRootData {
  const workDocumentRootPath = '/Users/mock/Work'
  const personalDocumentRootPath = '/Users/mock/Personal'
  const workEntry = makeEntry(workDocumentRootPath, 'work-home.md', 'Work Home')
  const personalEntry = makeEntry(personalDocumentRootPath, 'personal-home.md', 'Personal Home')

  return {
    workDocumentRootPath,
    personalDocumentRootPath,
    entriesByDocumentRootPath: {
      [workDocumentRootPath]: [workEntry],
      [personalDocumentRootPath]: [personalEntry],
    },
    contentByPath: {
      [workEntry.path]: '# Work Home\n\nWork body',
      [personalEntry.path]: '# Personal Home\n\nPersonal body',
    },
  }
}

async function installFolderSwitchMocks(page: Page): Promise<SmokeDocumentRootData> {
  const data = buildSmokeDocumentRootData()
  await page.addInitScript((data: SmokeDocumentRootData) => {
    localStorage.clear()
    localStorage.setItem('ink:welcome-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    let selectedDocumentRootPath = data.workDocumentRootPath
    let handlers: Record<string, MockHandler> | null = null
    const saveCalls: SaveCall[] = []
    const contentByPath = { ...data.contentByPath }
    const documentRootPaths = new Set([data.workDocumentRootPath, data.personalDocumentRootPath])
    const smokeWindow = window as Window & { __staleDocumentRootSaveProbe?: SaveCall[] }
    smokeWindow.__staleDocumentRootSaveProbe = saveCalls

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value: unknown) {
        handlers = value as Record<string, MockHandler>
        handlers.load_document_locations = () => ({
          recent_folders: [
            { label: 'Work Vault', path: data.workDocumentRootPath },
            { label: 'Personal Vault', path: data.personalDocumentRootPath },
          ],
          selected_root: selectedDocumentRootPath,
        })
        handlers.save_document_locations = (args = {}) => {
          const list = args.locations as { selected_root?: unknown }
          if (typeof list.selected_root === 'string') selectedDocumentRootPath = list.selected_root
          return structuredClone(args.locations)
        }
        handlers.check_document_root_exists = (args = {}) => documentRootPaths.has(String(args.path))
        handlers.list_document_files = (args = {}) => data.entriesByDocumentRootPath[String(args.path)] ?? []
        handlers.refresh_document_index = handlers.list_document_files
        handlers.list_document_folders = () => []
        handlers.list_views = () => []
        handlers.read_document_source = (args = {}) => contentByPath[String(args.path)] ?? ''
        handlers.validate_document_source = () => true
        handlers.save_document_source = (args = {}) => {
          const path = String(args.path)
          const content = String(args.content)
          saveCalls.push({ path, content, selectedDocumentRootPath })
          contentByPath[path] = content
          return null
        }
        handlers.get_modified_files = () => []
        handlers.get_file_history = () => []
        handlers.is_git_repo = () => true
        handlers.sync_document_root_mcp_bridge = () => null
      },
      get() {
        return handlers
      },
    })
  }, data)
  return data
}

async function openNote(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: title, exact: true }).click()
}

async function openRawMode(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 5_000 })
}

async function setRawEditorContent(page: Page, content: string): Promise<void> {
  await page.evaluate((nextContent) => {
    const element = document.querySelector('.cm-content') as CodeMirrorElement | null
    const view = element?.cmTile?.view
    if (!view) throw new Error('CodeMirror view is missing')

    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: nextContent },
    })
  }, content)
}

async function readSaveProbe(page: Page): Promise<SaveCall[]> {
  return page.evaluate(() => {
    const smokeWindow = window as Window & { __staleDocumentRootSaveProbe?: SaveCall[] }
    return smokeWindow.__staleDocumentRootSaveProbe ?? []
  })
}

async function clearSaveProbe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const smokeWindow = window as Window & { __staleDocumentRootSaveProbe?: SaveCall[] }
    if (smokeWindow.__staleDocumentRootSaveProbe) smokeWindow.__staleDocumentRootSaveProbe.length = 0
  })
}

async function switchToPersonalFolder(page: Page): Promise<void> {
  await page.getByTestId('status-folder-trigger').click()
  await page.getByTestId('folder-menu-item-Personal Vault').click()
}

test('switching recent_folders clears stale pending editor saves @smoke', async ({ page }) => {
  const data = await installFolderSwitchMocks(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await openNote(page, 'work-home.md')
  await openRawMode(page)
  await setRawEditorContent(page, '# Work Home\n\nUnsaved draft before vault switch')

  await switchToPersonalFolder(page)
  await expect(page.getByRole('button', { name: 'personal-home.md', exact: true })).toBeVisible()
  expect(await readSaveProbe(page)).not.toEqual(expect.arrayContaining([
    expect.objectContaining({
      selectedDocumentRootPath: data.personalDocumentRootPath,
      path: `${data.workDocumentRootPath}/work-home.md`,
    }),
  ]))

  await clearSaveProbe(page)
  await page.waitForTimeout(1_800)
  expect(await readSaveProbe(page)).toEqual([])
})
