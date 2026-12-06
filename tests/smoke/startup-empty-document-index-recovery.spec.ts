import { test, expect, type Page } from '@playwright/test'
import path from 'node:path'

type CommandArgs = Record<string, unknown> | undefined
type CommandHandler = (args?: CommandArgs) => unknown
type HandlerMap = Record<string, CommandHandler>

interface TauriInternals {
  invoke: (command: string, args?: CommandArgs) => Promise<unknown>
  transformCallback: () => string
  unregisterCallback: () => void
}

type StartupWindow = Window & typeof globalThis & {
  __mockHandlers?: HandlerMap
  __startupReloadCount?: () => number
  __TAURI_INTERNALS__?: TauriInternals
}

const activeDocumentRootPath = path.join(process.cwd(), 'demo-documents')
const recoveredNotePath = path.join(activeDocumentRootPath, 'startup-recovered.md')
const recoveredEntry = {
  path: recoveredNotePath,
  filename: 'startup-recovered.md',
  title: 'Recovered Startup Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: 1_700_000_000,
  createdAt: 1_700_000_000,
  fileSize: 64,
  snippet: 'Recovered after the startup reload.',
  wordCount: 6,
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

async function installStartupRecoveryMock(page: Page): Promise<void> {
  await page.addInitScript(({ documentRootPath, noteEntry }) => {
    localStorage.setItem('ink:welcome-dismissed', '1')
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    const startupWindow = window as StartupWindow
    const noteContent = {
      [noteEntry.path]: '# Recovered Startup Note\n\nRecovered content.',
    }
    let reloadCount = 0

    function emptyArray(): unknown[] {
      return []
    }

    function commandPath(args: CommandArgs): string {
      return typeof args?.path === 'string' ? args.path : ''
    }

    const handlers: HandlerMap = {
      load_document_locations: () => ({
        recent_folders: [
          { label: 'Recovered Documents', path: documentRootPath },
          { label: 'Secondary Documents', path: `${documentRootPath}-secondary` },
        ],
        selected_root: documentRootPath,
      }),
      check_document_root_exists: () => true,
      get_settings: () => ({
        auto_pull_interval_minutes: null,
        autogit_enabled: false,
        autogit_idle_threshold_seconds: 90,
        autogit_inactive_threshold_seconds: 30,
        telemetry_consent: true,
        crash_reporting_enabled: null,
        analytics_enabled: null,
        anonymous_id: null,
        release_channel: null,
        theme_mode: null,
        ui_language: null,
        document_width_mode: null,
        sidebar_type_pluralization_enabled: null,
        default_ai_agent: null,
        default_ai_target: null,
        ai_model_providers: [],
      }),
      read_document_index_snapshot: () => null,
      refresh_document_index: (args) => {
        if (commandPath(args) !== documentRootPath) return emptyArray()
        reloadCount += 1
        return reloadCount === 1 ? emptyArray() : [noteEntry]
      },
      list_document_files: emptyArray,
      list_document_folders: emptyArray,
      list_views: emptyArray,
      get_modified_files: emptyArray,
      get_all_content: () => noteContent,
      read_document_source: (args) => new Map(Object.entries(noteContent)).get(commandPath(args)) ?? '',
      is_git_repo: () => true,
      sync_document_root_mcp_bridge: () => null,
      start_directory_watcher: () => null,
      stop_directory_watchers: () => null,
      update_menu_state: () => null,
    }

    startupWindow.__startupReloadCount = () => reloadCount
    startupWindow.__TAURI_INTERNALS__ = {
      transformCallback: () => crypto.randomUUID(),
      unregisterCallback: () => {},
      invoke: async (command, args) => {
        if (command === 'plugin:event|listen') return 1
        if (command === 'plugin:event|unlisten') return null
        const handler = new Map(Object.entries(handlers)).get(command)
        return handler ? handler(args) : new Map(Object.entries(startupWindow.__mockHandlers ?? {})).get(command)?.(args) ?? null
      },
    }
    startupWindow.isTauri = true
  }, { documentRootPath: activeDocumentRootPath, noteEntry: recoveredEntry })
}

async function startupReloadCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as StartupWindow).__startupReloadCount?.() ?? 0)
}

test('startup recovers notes after an empty first document index reload @smoke', async ({ page }) => {
  await installStartupRecoveryMock(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const recoveredFile = page.getByRole('button', { name: 'startup-recovered.md', exact: true })
  await expect(recoveredFile).toBeVisible({ timeout: 8_000 })
  await recoveredFile.click()
  await expect(page.getByText('Recovered content.', { exact: true })).toBeVisible()
  await expect.poll(() => startupReloadCount(page)).toBeGreaterThanOrEqual(2)
})
