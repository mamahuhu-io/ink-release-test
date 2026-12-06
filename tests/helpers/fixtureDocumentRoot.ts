import { expect, type Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { FolderNode, ModifiedFile } from '../../src/types'
import { installFixtureDesktopBridgeInBrowser } from './fixtureDesktopBridge'
import { initializeFixtureDocuments } from './fixtureDocumentInit'

const FIXTURE_DOCUMENT_ROOT = path.resolve('tests/fixtures/document-folder')
const FIXTURE_DOCUMENT_ROOT_READY_TIMEOUT = 30_000
const FIXTURE_DOCUMENT_ROOT_REMOVE_RETRIES = 10
const FIXTURE_DOCUMENT_ROOT_REMOVE_RETRY_DELAY_MS = 100
interface FixturePageArgs {
  page: Page
}

interface FixtureDocumentRootOptions {
  isGitRepo?: boolean
  expectedReadyTitle?: string
  folders?: FolderNode[]
  installedAiAgents?: string[]
  modifiedFiles?: ModifiedFile[]
}

interface RemoveFixtureDocumentRootArgs {
  tempDocumentRoot: string
}

export function createFixtureDocumentRootCopy(): string {
  const tempDocumentRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-test-document-root-'))
  fs.cpSync(FIXTURE_DOCUMENT_ROOT, tempDocumentRoot, { recursive: true, dereference: true })
  return tempDocumentRoot
}

function removeFixtureDocumentRootDirectory({ tempDocumentRoot }: RemoveFixtureDocumentRootArgs): void {
  fs.rmSync(tempDocumentRoot, {
    recursive: true,
    force: true,
    maxRetries: FIXTURE_DOCUMENT_ROOT_REMOVE_RETRIES,
    retryDelay: FIXTURE_DOCUMENT_ROOT_REMOVE_RETRY_DELAY_MS,
  })
}

export function removeFixtureDocumentRootCopy(tempDocumentRoot: string | null | undefined): void {
  if (!tempDocumentRoot) return
  removeFixtureDocumentRootDirectory({ tempDocumentRoot })
}

async function revealReadyDocument(page: Page, documentRootPath: string, expectedTitle: string): Promise<void> {
  const handle = await page.waitForFunction(async ({ root, title }) => {
    const entries = await window.__mockHandlers?.list_document_files({ path: root })
    return entries?.find((entry: { path: string; filename: string; title: string }) =>
      entry.title === title || entry.filename === title) ?? null
  }, { root: documentRootPath, title: expectedTitle }, { timeout: FIXTURE_DOCUMENT_ROOT_READY_TIMEOUT })
  const entry = await handle.jsonValue()
  if (!entry) throw new Error('Expected an indexed fixture document')
  const folders = path.relative(documentRootPath, entry.path).split(path.sep).slice(0, -1)
  for (let index = 0; index < folders.length; index += 1) {
    const folder = folders.slice(0, index + 1).join('/')
    const row = page.getByRole('treeitem').filter({ has: page.getByTestId(`folder-row:${folder}`) })
    const expand = row.getByRole('button', { name: `Expand ${folders[index]}`, exact: true })
    if (await expand.isVisible()) await expand.click()
  }
  await expect(page.getByRole('button', { name: entry.filename, exact: true })).toBeVisible({
    timeout: FIXTURE_DOCUMENT_ROOT_READY_TIMEOUT,
  })
}

async function waitForFixtureDocumentRootReady({ page, expectedTitle, documentRootPath }: FixturePageArgs & { expectedTitle: string; documentRootPath: string }): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(window.__mockHandlers?.list_document_files))
  await page.locator('.app__sidebar').waitFor({ timeout: FIXTURE_DOCUMENT_ROOT_READY_TIMEOUT })
  if (await page.getByText(expectedTitle, { exact: true }).first().isVisible()) return
  await revealReadyDocument(page, documentRootPath, expectedTitle)
}

async function installFixtureDocumentInitScript(options: {
  page: Page
  documentRootPath: string
  isGitRepo: boolean
  folders: FolderNode[]
  installedAiAgents: string[]
  modifiedFiles?: ModifiedFile[]
}) {
  await options.page.addInitScript(initializeFixtureDocuments, {
    dismissedKey: 'ink:claude-code-onboarding-dismissed',
    fixtureFolders: options.folders,
    fixtureInstalledAiAgents: options.installedAiAgents,
    initialIsGitRepo: options.isGitRepo,
    fixtureModifiedFiles: options.modifiedFiles,
    resolvedDocumentRootPath: options.documentRootPath,
  })
}

function fixtureDefaults(options: FixtureDocumentRootOptions) {
  return {
    isGitRepo: options.isGitRepo ?? true,
    folders: options.folders ?? [],
    installedAiAgents: options.installedAiAgents ?? [],
    modifiedFiles: options.modifiedFiles,
  }
}

export async function openFixtureDocumentRoot(
  page: Page,
  documentRootPath: string,
  options: FixtureDocumentRootOptions = {},
): Promise<void> {
  await installFixtureDocumentInitScript({
    page,
    documentRootPath,
    ...fixtureDefaults(options),
  })
  await waitForFixtureDocumentRootReady({
    page,
    documentRootPath,
    expectedTitle: options.expectedReadyTitle ?? 'Alpha Project',
  })
}

async function installFixtureDesktopBridge({ page }: FixturePageArgs): Promise<void> {
  await page.evaluate(installFixtureDesktopBridgeInBrowser)

  await page.waitForFunction(() => Boolean(window.__TAURI_INTERNALS__))
}

/**
 * Browser harness for desktop command-routing tests.
 *
 * This stubs the Tauri invoke bridge inside Playwright so tests can exercise
 * renderer shortcut dispatch and desktop menu-command dispatch without a native
 * shell. It is deterministic, but it is not a substitute for real native QA.
 */
export async function openFixtureDocumentRootDesktopHarness(
  page: Page,
  documentRootPath: string,
  options: FixtureDocumentRootOptions = {},
): Promise<void> {
  await openFixtureDocumentRoot(page, documentRootPath, options)
  await installFixtureDesktopBridge({ page })
}
