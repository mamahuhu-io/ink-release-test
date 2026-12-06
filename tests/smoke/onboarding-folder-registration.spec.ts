import { test, expect, type Page } from '@playwright/test'

interface MockConfig {
  availablePaths: string[]
  promptPath: string
}

interface PersistedState {
  selected_root: string | null
  availablePaths: string[]
  recent_folders: Array<{
    label: string
    path: string
  }>
}

const CREATED_FOLDER_PATH = '/Users/mock/Documents/New folder'
const STATE_KEY = 'ink:test-document-root-state'

async function installOnboardingDocumentRootMocks(page: Page, config: MockConfig) {
  await page.addInitScript((mockConfig) => {
    const stateKey = 'ink:test-document-root-state'
    const defaultSettings = {
      auto_pull_interval_minutes: null,
      telemetry_consent: true,
      crash_reporting_enabled: null,
      analytics_enabled: null,
      anonymous_id: null,
      release_channel: null,
    }
    const buildEntries = (documentRootPath: string) => {
      if (!documentRootPath || !mockConfig.availablePaths.includes(documentRootPath)) {
        return []
      }

      return [{
        path: `${documentRootPath}/welcome.md`,
        filename: 'welcome.md',
        title: 'Welcome',
        isA: 'Note',
        aliases: [],
        belongsTo: [],
        relatedTo: [],
        status: null,
        archived: false,
        modifiedAt: 1700000000,
        createdAt: null,
        fileSize: 256,
        snippet: 'Welcome note',
        wordCount: 3,
        relationships: {},
        properties: {},
        template: null,
        sort: null,
        outgoingLinks: [],
      }]
    }
    const defaultState = {
      recent_folders: [],
      selected_root: null,
      availablePaths: [...mockConfig.availablePaths],
    }

    const readState = (): PersistedState => {
      const raw = localStorage.getItem(stateKey)
      return raw ? JSON.parse(raw) as PersistedState : defaultState
    }

    const writeState = (state: PersistedState) => {
      localStorage.setItem(stateKey, JSON.stringify(state))
    }

    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    if (!localStorage.getItem(stateKey)) {
      writeState(defaultState)
    }

    Object.defineProperty(window, 'prompt', {
      configurable: true,
      value: () => mockConfig.promptPath,
    })

    let ref: Record<string, unknown> | null = null

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value) {
        ref = value as Record<string, unknown>
        ref.load_document_locations = () => {
          const state = readState()
          return {
            recent_folders: [...state.recent_folders],
            selected_root: state.selected_root,
          }
        }
        ref.save_document_locations = (args: { locations: PersistedState }) => {
          const state = readState()
          writeState({
            ...state,
            recent_folders: [...args.locations.recent_folders],
            selected_root: args.locations.selected_root,
          })
          return structuredClone(args.locations)
        }
        ref.check_document_root_exists = (args: { path?: string | null }) => {
          const state = readState()
          return !!args.path && state.availablePaths.includes(args.path)
        }
        ref.create_document_folder = (args: { targetPath?: string | null }) => {
          if (!args.targetPath) {
            throw new Error('Target path is required')
          }

          const state = readState()
          writeState({
            ...state,
            availablePaths: [...new Set([...state.availablePaths, args.targetPath])],
          })
          return args.targetPath
        }
        ref.list_document_files = (args: { path?: string | null }) => buildEntries(args.path ?? readState().selected_root ?? '')
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => {
          const activeDocumentRoot = readState().selected_root ?? ''
          return Object.fromEntries(
            buildEntries(activeDocumentRoot).map((entry) => [entry.path, '# Welcome\n\nWelcome note']),
          )
        }
        ref.read_document_source = () => '# Welcome\n\nWelcome note'
        ref.get_modified_files = () => []
        ref.get_file_history = () => []
        ref.get_settings = () => defaultSettings
        ref.save_settings = () => null
      },
      get() {
        return ref
      },
    })
  }, config)
}

async function readPersistedState(page: Page): Promise<PersistedState> {
  return page.evaluate((stateKey) => (
    JSON.parse(localStorage.getItem(stateKey) ?? 'null') as PersistedState
  ), STATE_KEY)
}

test('opening an existing folder from onboarding persists the selection and survives reload @smoke', async ({ page }) => {
  const documentRootPath = '/Users/mock/Work'
  const documentRootUrl = 'file:///Users/mock/Work'

  await installOnboardingDocumentRootMocks(page, {
    availablePaths: [documentRootPath],
    promptPath: documentRootUrl,
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await page.getByTestId('welcome-open-folder').click()

  await expect(page.getByRole('button', { name: 'welcome.md', exact: true })).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('status-folder-trigger')).toContainText('Work')

  await expect.poll(() => readPersistedState(page)).toEqual({
    recent_folders: [{
      label: 'Work',
      path: documentRootPath,
    }],
    selected_root: documentRootPath,
    availablePaths: [documentRootPath],
  })

  await page.reload({ waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('welcome-screen')).not.toBeVisible()
  await expect(page.getByTestId('status-folder-trigger')).toContainText('Work')
  await expect(page.getByRole('button', { name: 'welcome.md', exact: true })).toBeVisible()
})

test('creating a folder from onboarding persists the explicit selection and survives reload @smoke', async ({ page }) => {
  await installOnboardingDocumentRootMocks(page, {
    availablePaths: [],
    promptPath: `file://${CREATED_FOLDER_PATH}`,
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await page.getByRole('button', { name: 'Create folder', exact: true }).click()

  await expect(page.getByRole('button', { name: 'welcome.md', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('status-folder-trigger')).toContainText('New folder')

  await expect.poll(async () => (await readPersistedState(page)).selected_root).toBe(CREATED_FOLDER_PATH)
  await expect.poll(async () => (await readPersistedState(page)).availablePaths).toEqual([CREATED_FOLDER_PATH])

  await page.reload({ waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('welcome-screen')).not.toBeVisible()
  await expect(page.getByTestId('status-folder-trigger')).toContainText('New folder')
  await expect(page.getByRole('button', { name: 'welcome.md', exact: true })).toHaveCount(0)
})
