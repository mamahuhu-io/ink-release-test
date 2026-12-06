import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'

const DEFAULT_DOCUMENT_ROOT_PATH = path.resolve(process.cwd(), 'demo-documents')

async function mockFreshStart(
  page: Page,
  options: {
    selectedDocumentRootPath: string | null
    checkExistingPath: string
    rememberWelcomeDismissal?: boolean
  },
) {
  await page.addInitScript((config) => {
    type Handler = (args?: Record<string, unknown>) => unknown
    type BrowserWindow = Window & typeof globalThis & {
      __mockHandlers?: Record<string, Handler>
    }

    const browserWindow = window as BrowserWindow

    localStorage.clear()
    localStorage.setItem('ink:ai-agents-onboarding-dismissed', '1')
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')
    if (config.rememberWelcomeDismissal) {
      localStorage.setItem('ink:welcome-dismissed', '1')
    }

    const applyOverrides = (handlers?: Record<string, Handler> | null) => {
      if (!handlers) return handlers ?? null

      const originalGetSettings = handlers.get_settings
      handlers.get_settings = () => ({
        ...(typeof originalGetSettings === 'function' ? originalGetSettings() as Record<string, unknown> : {}),
        telemetry_consent: null,
        crash_reporting_enabled: null,
        analytics_enabled: null,
        anonymous_id: null,
      })
      handlers.load_document_locations = () => ({
        recent_folders: [],
        selected_root: config.selectedDocumentRootPath,
      })
      handlers.check_document_root_exists = (args?: Record<string, unknown>) => args?.path === config.checkExistingPath

      return handlers
    }

    let ref = applyOverrides(browserWindow.__mockHandlers) ?? null

    Object.defineProperty(browserWindow, '__mockHandlers', {
      configurable: true,
      set(value) {
        ref = applyOverrides(value as Record<string, Handler> | undefined) ?? null
      },
      get() {
        return applyOverrides(ref) ?? ref
      },
    })
  }, options)
}

test('accepting telemetry consent on a fresh start opens the document welcome screen @smoke', async ({ page }) => {
  await mockFreshStart(page, {
    selectedDocumentRootPath: null,
    checkExistingPath: DEFAULT_DOCUMENT_ROOT_PATH,
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByText('Help improve Ink')).toBeVisible()
  await page.getByTestId('telemetry-accept').click()

  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await expect(page.getByTestId('welcome-open-folder')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open file…', exact: true })).toBeVisible()
})

test('telemetry consent still leaves the document welcome screen fully keyboard navigable @smoke', async ({ page }) => {
  await mockFreshStart(page, {
    selectedDocumentRootPath: null,
    checkExistingPath: DEFAULT_DOCUMENT_ROOT_PATH,
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('telemetry-decline')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('telemetry-accept')).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Open file…', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('welcome-open-folder')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Create folder', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByTestId('welcome-open-folder')).toBeFocused()

  let dialogHandled = false
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Open folder')
    await dialog.dismiss()
    dialogHandled = true
  })
  await page.keyboard.press('Enter')
  await expect.poll(() => dialogHandled).toBe(true)

  await expect(page.getByTestId('welcome-screen')).toBeVisible()

  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Open file…', exact: true })).toBeFocused()
})

for (const action of ['accept', 'decline'] as const) {
  test(`${action} telemetry restores the explicitly selected document root @smoke`, async ({ page }) => {
    await mockFreshStart(page, {
      selectedDocumentRootPath: DEFAULT_DOCUMENT_ROOT_PATH,
      checkExistingPath: DEFAULT_DOCUMENT_ROOT_PATH,
      rememberWelcomeDismissal: true,
    })

    await page.goto('/', { waitUntil: 'domcontentloaded' })

    await expect(page.getByText('Help improve Ink')).toBeVisible()
    await page.getByTestId(`telemetry-${action}`).click()

    await expect(page.getByTestId('welcome-screen')).toHaveCount(0)
    await expect(page.getByTestId('status-folder-trigger')).toBeVisible()
    await expect(page.getByRole('button', { name: '24q4.md', exact: true })).toBeVisible()
  })
}
