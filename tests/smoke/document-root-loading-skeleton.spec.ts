import { test, expect, type Page } from '@playwright/test'
import { sendShortcut } from './helpers'

type MockHandlers = Record<string, (args?: unknown) => unknown>
type MockWindow = Window & {
  __resolveDocumentRootScan?: () => void
}

const slowDocumentRootEntries = [
  {
    path: '/vault/large-vault-note.md',
    filename: 'large-vault-note.md',
    title: 'Large Vault Note',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 1700000000,
    createdAt: 1700000000,
    fileSize: 128,
    snippet: 'A note that appears after the slow vault scan finishes.',
    wordCount: 12,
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
  },
]

async function installSlowDocumentRootMock(page: Page): Promise<void> {
  await page.addInitScript((entries) => {
    localStorage.setItem('ink:welcome-dismissed', '1')
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    const mockWindow = window as MockWindow
    let handlers: MockHandlers | null = null
    const noteContent = {
      '/vault/large-vault-note.md': '# Large Vault Note\n\nLoaded content.',
    }
    const readCommandPath = (args: unknown) =>
      typeof (args as { path?: unknown })?.path === 'string'
        ? (args as { path: string }).path
        : ''
    let resolveSlowScan: ((value: unknown) => void) | null = null
    const slowScan = new Promise((resolve) => {
      resolveSlowScan = resolve
    })
    mockWindow.__resolveDocumentRootScan = () => resolveSlowScan?.(entries)

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value: unknown) {
        handlers = value as MockHandlers
        handlers.load_document_locations = () => ({
          recent_folders: [{ label: 'Large Vault', path: '/vault' }],
          selected_root: '/vault',
        })
        handlers.check_document_root_exists = () => true
        handlers.get_settings = () => ({
          auto_pull_interval_minutes: null,
          auto_advance_inbox_after_organize: null,
          telemetry_consent: true,
          crash_reporting_enabled: null,
          analytics_enabled: null,
          anonymous_id: null,
          release_channel: null,
        })
        handlers.list_document_files = () => slowScan
        handlers.list_document_folders = () => []
        handlers.list_views = () => []
        handlers.get_modified_files = () => []
        handlers.get_all_content = () => noteContent
        handlers.read_document_source = (args: unknown) => noteContent[readCommandPath(args) as keyof typeof noteContent] ?? ''
      },
      get() {
        return handlers
      },
    })
  }, slowDocumentRootEntries)
}

async function expectUnifiedShellWhileDocumentRootLoads(page: Page): Promise<void> {
  await expect(page.getByTestId('startup-shell-fallback')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('vault-loading-skeleton')).not.toBeVisible()
  await expect(page.getByTestId('sidebar-loading-favorites')).not.toBeVisible()
  await expect(page.getByTestId('sidebar-loading-views')).not.toBeVisible()
  await expect(page.getByTestId('sidebar-loading-types')).not.toBeVisible()
  await expect(page.getByTestId('sidebar-loading-folders')).not.toBeVisible()
  await expect(page.getByTestId("document-list-loading-skeleton")).not.toBeVisible()
  await expect(page.getByTestId('breadcrumb-title-skeleton')).not.toBeVisible()
  await expect(page.getByTestId('editor-content-skeleton')).not.toBeVisible()
  await expect(page.getByText('Select a note to start editing')).not.toBeVisible()
  await expect(page.getByTestId('status-folder-reloading')).not.toBeVisible()
}

async function resolveDocumentRootScan(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as MockWindow).__resolveDocumentRootScan?.()
  })
}

async function expectLoadedDocumentRootSearch(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'large-vault-note.md', exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('startup-shell-fallback')).not.toBeVisible()
  await expect(page.getByTestId('vault-loading-skeleton')).not.toBeVisible()
  await expect(page.getByTestId('status-folder-reloading')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'large-vault-note.md', exact: true })).toBeVisible()

  await sendShortcut(page, 'p', ['Control'])
  await expect(page.getByTestId('quick-open-palette')).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('quick-open-palette').getByText('large-vault-note.md', { exact: true })).toBeVisible()
}

test('slow document root open keeps one startup shell visible while notes load', async ({ page }) => {
  await installSlowDocumentRootMock(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#ink-boot-diagnostics')).toHaveCount(0)
  await expectUnifiedShellWhileDocumentRootLoads(page)
  await resolveDocumentRootScan(page)
  await expectLoadedDocumentRootSearch(page)
})
