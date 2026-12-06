import { test, expect, type Page } from '@playwright/test'
import { executeCommand, openCommandPalette } from './helpers'

type MockHandlers = Record<string, (args?: unknown) => unknown>
type MockWindow = Window & {
  __markDocumentRootMissing?: () => void
}

const entry = {
  path: '/documents/note/runtime.md',
  filename: 'runtime.md',
  title: 'Runtime Document Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: 1700000000,
  createdAt: 1700000000,
  fileSize: 64,
  snippet: 'Loaded before the document root disappears.',
  wordCount: 7,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  sidebarLabel: null,
  template: null,
  sort: null,
  view: null,
  visible: true,
  organized: false,
  favorite: false,
  favoriteIndex: null,
  listPropertiesDisplay: [],
  outgoingLinks: [],
  properties: {},
  hasH1: true,
  fileKind: 'markdown',
}

async function installMissingDocumentRootMock(page: Page): Promise<void> {
  await page.addInitScript((noteEntry: typeof entry) => {
    localStorage.setItem('ink:welcome-dismissed', '1')
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    const missingError = () => new Error('Active vault is not available')
    const mockWindow = window as MockWindow
    let documentRootAvailable = true
    let handlers: MockHandlers | null = null

    mockWindow.__markDocumentRootMissing = () => {
      documentRootAvailable = false
    }

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value: unknown) {
        handlers = value as MockHandlers
        handlers.load_document_locations = () => ({
          recent_folders: [{ label: 'Runtime Document', path: '/documents' }],
          selected_root: '/documents',
        })
        handlers.check_document_root_exists = () => documentRootAvailable
        handlers.get_settings = () => ({
          auto_pull_interval_minutes: null,
          telemetry_consent: true,
          crash_reporting_enabled: null,
          analytics_enabled: null,
          anonymous_id: null,
          release_channel: null,
        })
        handlers.list_document_files = () => documentRootAvailable ? [noteEntry] : Promise.reject(new Error('No such file or directory'))
        handlers.refresh_document_index = () => documentRootAvailable ? [noteEntry] : Promise.reject(new Error('No such file or directory'))
        handlers.list_document_folders = () => documentRootAvailable ? [] : Promise.reject(missingError())
        handlers.list_views = () => documentRootAvailable ? [] : Promise.reject(missingError())
        handlers.get_modified_files = () => documentRootAvailable ? [] : Promise.reject(missingError())
        handlers.get_all_content = () => ({ [noteEntry.path]: '# Runtime Document Note\n\nBody.' })
        handlers.read_document_source = () => documentRootAvailable
          ? '# Runtime Document Note\n\nBody.'
          : Promise.reject(missingError())
        handlers.is_git_repo = () => true
        handlers.sync_document_root_mcp_bridge = () => null
      },
      get() {
        return handlers
      },
    })
  }, entry)
}

test('missing active document root reload shows recovery state and clears stale notes', async ({ page }) => {
  await installMissingDocumentRootMock(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await page.getByRole('button', { name: 'Expand note', exact: true }).click()
  await page.getByRole('button', { name: 'runtime.md', exact: true }).click()
  await expect(page.getByRole('application', { name: 'Rich text editor' })).toContainText('Runtime Document Note')

  await page.evaluate(() => {
    (window as MockWindow).__markDocumentRootMissing?.()
  })
  await openCommandPalette(page)
  await executeCommand(page, 'Reload Folder')

  await expect(page.getByTestId('welcome-screen')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('welcome-screen')).toContainText('/documents')
  await expect(page.getByTestId('welcome-open-folder')).toHaveText('Open folder')
  await expect(page.getByTestId('welcome-open-folder')).toBeEnabled()
  await expect(page.getByRole('button', { name: 'runtime.md', exact: true })).toHaveCount(0)
  await expect(page.getByRole('application', { name: 'Rich text editor' })).toHaveCount(0)
})
