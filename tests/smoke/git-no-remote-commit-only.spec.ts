import { test, expect } from '@playwright/test'
import path from 'node:path'
import { executeCommand, openCommandPalette } from './helpers'

function installNestedDirectoryGitOverrides(options: { directory: string; directoryDelay: number; remoteDelay: number }) {
  type Handler = (args?: Record<string, unknown>) => unknown
  type BrowserWindow = Window & typeof globalThis & {
    __gitPushCalls?: number
    __gitCommitDocumentRoots?: string[]
    __nestedDocumentRoot?: string
    __mockHandlers?: Record<string, Handler>
  }

  const browserWindow = window as BrowserWindow
  const locations = { recent_folders: [{ path: options.directory, label: 'Documents' }], selected_root: options.directory }
  let directoryLoad: Promise<typeof locations> | null = null

  const applyOverrides = (handlers?: Record<string, Handler> | null) => {
    if (!handlers) return handlers ?? null

    handlers.get_settings = () => ({ telemetry_consent: false, ai_enabled: false, ui_language: 'en' })
    handlers.load_document_locations = () => {
      directoryLoad ??= new Promise(resolve => setTimeout(() => resolve(locations), options.directoryDelay))
      return directoryLoad
    }
    handlers.git_remote_status = async () => {
      await new Promise(resolve => setTimeout(resolve, options.remoteDelay))
      return { branch: 'main', ahead: 0, behind: 0, hasRemote: false }
    }
    handlers.get_git_document_context = (args) => {
      const documentRootPath = String(args?.documentRootPath ?? '')
      browserWindow.__nestedDocumentRoot = documentRootPath
      return {
        documentRootPath,
        repositoryRoot: '/parent-repository',
        relativePathspec: 'docs',
        rootRelation: 'ancestor',
        resolutionFailure: null,
      }
    }
    handlers.git_commit = (args) => {
      browserWindow.__gitCommitDocumentRoots?.push(String(args?.documentRootPath ?? ''))
      return '[main abc1234] nested vault commit'
    }
    handlers.git_push = () => {
      browserWindow.__gitPushCalls = (browserWindow.__gitPushCalls ?? 0) + 1
      return { status: 'ok', message: 'Pushed to remote' }
    }

    return handlers
  }

  browserWindow.__gitPushCalls = 0
  browserWindow.__gitCommitDocumentRoots = []

  let ref = applyOverrides(browserWindow.__mockHandlers ?? {})
  Object.defineProperty(browserWindow, '__mockHandlers', {
    configurable: true,
    set(value) {
      ref = applyOverrides(value as Record<string, Handler> | undefined) ?? null
    },
    get() {
      return applyOverrides(ref) ?? ref
    },
  })
}

for (const scenario of [
  { label: 'normal initialization', directoryDelay: 0, remoteDelay: 0 },
  { label: 'slow initialization', directoryDelay: 3000, remoteDelay: 4000 },
]) {
  test(`nested parent-repository directory commits stay scoped and local without a remote (${scenario.label}) @smoke`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.addInitScript(installNestedDirectoryGitOverrides, {
      directory: path.resolve('demo-documents'),
      directoryDelay: scenario.directoryDelay,
      remoteDelay: scenario.remoteDelay,
    })

    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('status-folder-trigger')).toHaveText('Documents')

    await expect(page.getByTestId('status-no-remote')).toContainText('No remote')

    await openCommandPalette(page)
    await executeCommand(page, 'Open Settings')
    const gitRoot = page.getByTestId('settings-git-root')
    await expect(gitRoot).toHaveText('/parent-repository')
    await expect(gitRoot).toBeVisible()
    await page.keyboard.press('Escape')

    await openCommandPalette(page)
    await executeCommand(page, 'Commit & Push')

    if (scenario.remoteDelay > 0) {
      const commitAction = page.getByTestId('status-commit-push')
      await expect(commitAction).toHaveAttribute('aria-busy', 'true')
      await expect(commitAction).toBeEnabled()
    }

    await expect(page.getByRole('heading', { name: 'Commit' })).toBeVisible()
    await expect(page.getByText(/local commit only/i)).toBeVisible()

    await page.locator('textarea[placeholder="Commit message..."]').fill('test local commit')
    await page.getByRole('button', { name: 'Commit', exact: true }).click()

    await expect(page.locator('.fixed.bottom-8')).toContainText('Committed locally', { timeout: 5000 })
    await expect.poll(async () =>
      page.evaluate(() => (window as Window & { __gitPushCalls?: number }).__gitPushCalls ?? 0),
    ).toBe(0)
    await expect.poll(async () => page.evaluate(() => {
      const browserWindow = window as Window & {
        __gitCommitDocumentRoots?: string[]
        __nestedDocumentRoot?: string
      }
      return browserWindow.__gitCommitDocumentRoots?.[0] === browserWindow.__nestedDocumentRoot
    })).toBe(true)
  })
}
