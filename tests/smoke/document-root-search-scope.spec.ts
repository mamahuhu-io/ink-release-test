import { test, expect, type Page } from '@playwright/test'
import { sendShortcut } from './helpers'
import type { DocumentLocations } from '../../src/utils/documentLocationsStore'

const PRIMARY_DOCUMENT_ROOT = '/Users/mock/Field Notes'
const RESEARCH_DOCUMENT_ROOT = '/Users/mock/Research Lab'
const QUICK_OPEN_INPUT = '[data-testid="quick-open-palette"] input[placeholder="Search files"]'
const SEARCH_NEEDLE = 'document-root-needle'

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

interface SearchResultData {
  title: string
  path: string
  snippet: string
  score: number
  metadata_type: string | null
}

type MockHandler = (args?: Record<string, unknown>) => unknown
type MockWindow = Window & {
  __mockHandlers?: Record<string, MockHandler>
  __documentRootSearchCalls?: string[]
}
interface DocumentRootSearchInitData {
  contentByPathData: Record<string, string>
  entriesByDocumentRootData: Record<string, MockEntry[]>
  primaryDocumentRoot: string
  researchDocumentRoot: string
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
    modifiedAt: 1_700_000_000,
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

async function installDocumentRootSearchMocks(page: Page): Promise<void> {
  await page.route('**/api/documents/**', (route) => route.abort())

  const primaryEntry = createMockEntry(
    PRIMARY_DOCUMENT_ROOT,
    'primary-signal.md',
    'Primary Signal',
    `Primary folder has ${SEARCH_NEEDLE}`,
  )
  const researchEntry = createMockEntry(
    RESEARCH_DOCUMENT_ROOT,
    'research-beacon.md',
    'Research Beacon',
    `Research folder has ${SEARCH_NEEDLE}`,
  )
  const entriesByDocumentRoot: Record<string, MockEntry[]> = {
    [PRIMARY_DOCUMENT_ROOT]: [primaryEntry],
    [RESEARCH_DOCUMENT_ROOT]: [researchEntry],
  }
  const contentByPath = Object.fromEntries(
    [primaryEntry, researchEntry].map((entry) => [entry.path, `# ${entry.title}\n\n${entry.snippet}`]),
  )

  await page.addInitScript((data: DocumentRootSearchInitData) => {
    localStorage.clear()
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    const mockWindow = window as MockWindow
    mockWindow.__documentRootSearchCalls = []
    let ref: Record<string, MockHandler> | undefined
    const entriesByDocumentRootData = data.entriesByDocumentRootData
    const contentByPathData = data.contentByPathData
    let locations: DocumentLocations = {
      recent_folders: [
        { label: 'Field Notes', path: data.primaryDocumentRoot },
        { label: 'Research Lab', path: data.researchDocumentRoot },
      ],
      selected_root: data.primaryDocumentRoot,
    }


    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value: Record<string, MockHandler>) {
        ref = value
        ref.load_document_locations = () => structuredClone(locations)
        ref.save_document_locations = (args?: Record<string, unknown>) => {
          locations = structuredClone(args?.locations as DocumentLocations)
          return structuredClone(locations)
        }
        ref.get_settings = () => ({ telemetry_consent: false, ai_enabled: false, ui_language: 'en' })
        ref.check_document_root_exists = (args?: Record<string, unknown>) =>
          args?.path === data.primaryDocumentRoot || args?.path === data.researchDocumentRoot
        ref.list_document_files = (args?: Record<string, unknown>) => entriesByDocumentRootData[String(args?.path ?? '')] ?? []
        ref.refresh_document_index = (args?: Record<string, unknown>) => entriesByDocumentRootData[String(args?.path ?? '')] ?? []
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => contentByPathData
        ref.read_document_source = (args?: Record<string, unknown>) => contentByPathData[String(args?.path ?? '')] ?? ''
        ref.get_modified_files = () => []
        ref.get_file_history = () => []
        ref.search_document_files = (args?: Record<string, unknown>) => {
          const documentRootPath = String(args?.documentRootPath ?? '')
          mockWindow.__documentRootSearchCalls?.push(documentRootPath)
          const query = String(args?.query ?? '').toLowerCase()
          const results = (entriesByDocumentRootData[documentRootPath] ?? [])
            .filter((entry) => `${entry.title} ${entry.snippet}`.toLowerCase().includes(query))
            .map((entry): SearchResultData => ({
              title: entry.title,
              path: entry.path,
              snippet: entry.snippet,
              score: 1,
              metadata_type: entry.isA,
            }))
          return { results, elapsed_ms: 1 }
        }
      },
      get() {
        return ref
      },
    })
  }, {
    contentByPathData: contentByPath,
    entriesByDocumentRootData: entriesByDocumentRoot,
    primaryDocumentRoot: PRIMARY_DOCUMENT_ROOT,
    researchDocumentRoot: RESEARCH_DOCUMENT_ROOT,
  })
}

async function openQuickOpen(page: Page): Promise<void> {
  await page.locator('body').click()
  await sendShortcut(page, 'p', ['Control'])
  await expect(page.locator(QUICK_OPEN_INPUT)).toBeVisible()
}

async function openGlobalSearch(page: Page): Promise<void> {
  await page.locator('body').click()
  await sendShortcut(page, 'f', ['Control', 'Shift'])
  await expect(page.getByRole('button', { name: 'Close search', exact: true }).locator('..').getByPlaceholder('Search files', { exact: true })).toBeVisible()
}

async function assertSelectedRootSearch(page: Page, filename: string, otherFilename: string, documentRootPath: string) {
  await expect(page.getByRole('button', { name: filename, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: otherFilename, exact: true })).toHaveCount(0)

  await openQuickOpen(page)
  await page.locator(QUICK_OPEN_INPUT).fill('.md')
  const quickOpen = page.getByTestId('quick-open-palette')
  await expect(quickOpen.getByText(filename, { exact: true })).toBeVisible()
  await expect(quickOpen.getByText(otherFilename, { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(quickOpen).not.toBeVisible()

  await page.evaluate(() => { (window as MockWindow).__documentRootSearchCalls = [] })
  await openGlobalSearch(page)
  await page.getByRole('button', { name: 'Close search', exact: true }).locator('..').getByPlaceholder('Search files', { exact: true }).fill(SEARCH_NEEDLE)
  const search = page.getByRole('button', { name: 'Close search', exact: true }).locator('..')
  await expect(search.getByText(filename, { exact: true })).toBeVisible()
  await expect(search.getByText(otherFilename, { exact: true })).toHaveCount(0)
  const searchCalls = await page.evaluate(() => (window as MockWindow).__documentRootSearchCalls ?? [])
  expect(searchCalls.length).toBeGreaterThan(0)
  expect(new Set(searchCalls)).toEqual(new Set([documentRootPath]))
  await page.keyboard.press('Escape')
  await expect(search).not.toBeVisible()
}

test('@smoke selected document root scopes the file tree, quick open and full-text search', async ({ page }) => {
  await installDocumentRootSearchMocks(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('Field Notes')
  await assertSelectedRootSearch(page, 'primary-signal.md', 'research-beacon.md', PRIMARY_DOCUMENT_ROOT)

  await page.getByTestId('status-folder-trigger').click()
  await page.getByRole('button', { name: 'Research Lab', exact: true }).click()
  await expect(page.getByTestId('status-folder-trigger')).toHaveText('Research Lab')
  await assertSelectedRootSearch(page, 'research-beacon.md', 'primary-signal.md', RESEARCH_DOCUMENT_ROOT)
})
