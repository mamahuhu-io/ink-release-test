import { test, expect, type Page } from '@playwright/test'

async function installOnboardingMocks(page: Page, offline: boolean) {
  await page.addInitScript((isOffline: boolean) => {
    localStorage.clear()
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    let createdDocumentRootPath: string | null = null
    let locations: { recent_folders: Array<{ label: string; path: string }>; selected_root: string | null } = {
      recent_folders: [], selected_root: null,
    }
    let cloneCalls = 0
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
        ref.check_document_root_exists = (args: { path?: string }) => args.path === createdDocumentRootPath
        ref.create_document_folder = (args: { targetPath?: string | null }) => {
          if (args.targetPath !== '/Users/mock/Documents/Getting Started') {
            throw new Error(`Unexpected local folder target: ${args.targetPath}`)
          }
          createdDocumentRootPath = args.targetPath
          return args.targetPath
        }
        ref.list_document_files = () => []
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => ({})
        ref.clone_git_repo = () => { cloneCalls += 1 }
        Object.assign(window, { __cloneCalls: () => cloneCalls })
      },
      get() { return ref },
    })
    Object.defineProperty(window, 'prompt', {
      configurable: true,
      value: () => '/Users/mock/Documents/Getting Started',
    })
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => !isOffline,
    })
  }, offline)
}

async function createLocalFolder(page: Page) {
  await page.getByRole('button', { name: 'Create folder', exact: true }).click()
  await expect(page.getByTestId('status-folder-trigger')).toContainText('Getting Started')
  await expect.poll(() => page.evaluate(() => window.__mockHandlers?.load_document_locations())).toEqual({
    recent_folders: [{ label: 'Getting Started', path: '/Users/mock/Documents/Getting Started' }],
    selected_root: '/Users/mock/Documents/Getting Started',
  })
}

test('offline welcome keeps local file and folder actions available', async ({ page }) => {
  await installOnboardingMocks(page, true)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open file…', exact: true })).toBeEnabled()
  await expect(page.getByTestId('welcome-open-folder')).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Create folder', exact: true })).toBeEnabled()
  await createLocalFolder(page)
  await expect.poll(() => page.evaluate(() => window.__mockHandlers?.list_document_files({ path: '/Users/mock/Documents/Getting Started' }))).toEqual([])
})

test('folder menu opens and cancels generic Git clone without starting a clone', async ({ page }) => {
  await installOnboardingMocks(page, true)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await createLocalFolder(page)
  await page.getByTestId('status-folder-trigger').click()
  await page.getByRole('button', { name: 'Clone Git repo', exact: true }).click()
  await expect(page.getByTestId('clone-repository-modal')).toBeVisible()
  await expect(page.getByTestId('clone-repo-url')).toBeEditable()
  await page.getByTestId('clone-repository-cancel').click()
  await expect(page.getByTestId('clone-repository-modal')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => Reflect.get(window, '__cloneCalls')())).toBe(0)
  await expect(page.getByTestId('status-folder-trigger')).toContainText('Getting Started')
})
