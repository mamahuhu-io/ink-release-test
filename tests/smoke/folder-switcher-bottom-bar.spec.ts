import { test, expect, type Page } from '@playwright/test'
import { triggerMenuCommand } from './testBridge'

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
  modifiedAt: number | null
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

interface FolderSwitcherPaths {
  gettingStartedPath: string
  personalDocumentRootPath: string
  workDocumentRootPath: string
}

interface FolderSwitcherInitData {
  allContent: Record<string, string>
  gettingStartedRootExists: boolean
  entriesByDocumentRootPath: Record<string, MockEntry[]>
  paths: FolderSwitcherPaths
}

interface InstallFolderSwitcherMocksOptions {
  gettingStartedRootExists?: boolean
}

function createFolderSwitcherPaths(): FolderSwitcherPaths {
  return {
    gettingStartedPath: '/Users/mock/Documents/Getting Started',
    personalDocumentRootPath: '/Users/mock/Personal',
    workDocumentRootPath: '/Users/mock/Work',
  }
}

function createMockEntry(documentRootPath: string, filename: string, title: string, snippet: string): MockEntry {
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
    modifiedAt: 1700000000,
    createdAt: null,
    fileSize: 256,
    snippet,
    wordCount: 12,
    relationships: {},
    outgoingLinks: [],
    properties: {},
    template: null,
    sort: null,
  }
}

function buildEntriesByDocumentRootPath(paths: FolderSwitcherPaths): Record<string, MockEntry[]> {
  return {
    [paths.gettingStartedPath]: [createMockEntry(paths.gettingStartedPath, 'getting-started.md', 'Getting Started Note', 'Getting Started snippet')],
    [paths.workDocumentRootPath]: [createMockEntry(paths.workDocumentRootPath, 'work-home.md', 'Work Home', 'Work Home snippet')],
    [paths.personalDocumentRootPath]: [createMockEntry(paths.personalDocumentRootPath, 'personal-home.md', 'Personal Home', 'Personal Home snippet')],
  }
}

function buildAllContent(entriesByDocumentRootPath: Record<string, MockEntry[]>): Record<string, string> {
  return Object.fromEntries(
    Object.values(entriesByDocumentRootPath)
      .flat()
      .map((entry) => [entry.path, `# ${entry.title}\n\n${entry.snippet}`]),
  )
}

function buildFolderSwitcherInitData(gettingStartedRootExists: boolean): FolderSwitcherInitData {
  const paths = createFolderSwitcherPaths()
  const entriesByDocumentRootPath = buildEntriesByDocumentRootPath(paths)

  return {
    allContent: buildAllContent(entriesByDocumentRootPath),
    gettingStartedRootExists,
    entriesByDocumentRootPath,
    paths,
  }
}

async function installFolderSwitcherMocks(
  page: Page,
  options: InstallFolderSwitcherMocksOptions = {},
) {
  const initData = buildFolderSwitcherInitData(options.gettingStartedRootExists ?? true)

  await page.addInitScript((data: FolderSwitcherInitData) => {
    localStorage.clear()
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    let locations = {
      recent_folders: [
        { label: 'Getting Started', path: data.paths.gettingStartedPath },
        { label: 'Work Vault', path: data.paths.workDocumentRootPath },
        { label: 'Personal Vault', path: data.paths.personalDocumentRootPath },
      ],
      selected_root: data.paths.workDocumentRootPath as string | null,
    }

    let ref: Record<string, unknown> | null = null

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value) {
        ref = value as Record<string, unknown>
        ref.load_document_locations = () => structuredClone(locations)
        ref.save_document_locations = (args: { locations: typeof locations }) => {
          locations = structuredClone(args.locations)
          return structuredClone(locations)
        }
        ref.check_document_root_exists = (args: { path?: string }) => {
          if (!args?.path) {
            return false
          }

          if (args.path === data.paths.gettingStartedPath) {
            return data.gettingStartedRootExists
          }

          return data.gettingStartedRootExists
            || args.path === data.paths.workDocumentRootPath
            || args.path === data.paths.personalDocumentRootPath
        }
        ref.list_document_files = (args: { path?: string }) => data.entriesByDocumentRootPath[args?.path ?? ''] ?? []
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => data.allContent
        ref.read_document_source = (args: { path?: string }) => data.allContent[args?.path ?? ''] ?? ''
        ref.get_modified_files = () => []
        ref.get_file_history = () => []

      },
      get() {
        return ref
      },
    })
  }, initData)
}

test('bottom bar document root switching works with keyboard and mouse @smoke', async ({ page }) => {
  await installFolderSwitcherMocks(page)

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const trigger = page.getByTestId('status-folder-trigger')
  const workFile = page.getByRole('button', { name: 'work-home.md', exact: true })
  const personalFile = page.getByRole('button', { name: 'personal-home.md', exact: true })

  await expect(trigger).toContainText('Work Vault')
  await expect(workFile).toBeVisible()

  await trigger.focus()
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('folder-menu-item-Getting Started')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('folder-menu-item-Work Vault')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('folder-menu-item-Personal Vault')).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(trigger).toContainText('Personal Vault')
  await expect(personalFile).toBeVisible()
  await expect(workFile).toHaveCount(0)

  await trigger.click()
  await page.getByTestId('folder-menu-item-Work Vault').click()

  await expect(trigger).toContainText('Work Vault')
  await expect(workFile).toBeVisible()
  await expect(personalFile).toHaveCount(0)


})

test('removing a selected folder keeps registered names and preserves documents @smoke', async ({ page }) => {
  await installFolderSwitcherMocks(page, { gettingStartedRootExists: false })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const trigger = page.getByTestId('status-folder-trigger')
  await expect(trigger).toContainText('Work Vault')
  await trigger.click()
  await expect(page.getByTestId('folder-menu-item-Getting Started')).toBeVisible()
  await page.getByTestId('folder-menu-item-Personal Vault').click()
  await expect(trigger).toContainText('Personal Vault')
  await expect(page.getByRole('button', { name: 'personal-home.md', exact: true })).toBeVisible()

  await triggerMenuCommand(page, 'folder-remove')
  await expect.poll(() => page.evaluate(() => window.__mockHandlers?.load_document_locations())).toEqual({
    recent_folders: [
      { label: 'Getting Started', path: '/Users/mock/Documents/Getting Started' },
      { label: 'Work Vault', path: '/Users/mock/Work' },
    ],
    selected_root: null,
  })
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__mockHandlers?.list_document_files({ path: '/Users/mock/Personal' })))
    .toEqual([expect.objectContaining({ path: '/Users/mock/Personal/personal-home.md' })])
  await expect.poll(() => page.evaluate(() => window.__mockHandlers?.read_document_source({ path: '/Users/mock/Personal/personal-home.md' })))
    .toBe('# Personal Home\n\nPersonal Home snippet')
})
