import { test, expect, type Page } from '@playwright/test'
import { findCommand, openCommandPalette, sendShortcut } from './helpers'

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

interface DocumentRootSeed {
  label: string
  path: string
  documentTitle?: string
}

interface EntryOptions {
  fileName?: string
  isA?: string
  snippet?: string
}

function untitledNoteRow(page: Page) {
  return page.getByRole('button', { name: /^untitled-document-\d+(?:-\d+)?\.md$/i }).first()
}

async function expectEmptyDocumentRoot(page: Page, path: string) {
  await expect.poll(() => page.evaluate(async (root) => {
    const handlers = window.__mockHandlers
    return {
      locations: await handlers?.load_document_locations(),
      entries: await handlers?.list_document_files({ path: root }),
    }
  }, path)).toMatchObject({
    locations: { selected_root: path, recent_folders: expect.arrayContaining([expect.objectContaining({ path })]) },
    entries: [],
  })
  await expect(page.getByRole('button', { name: 'AGENTS.md', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'CLAUDE.md', exact: true })).toHaveCount(0)
}

async function installEmptyDocumentRootMocks(
  page: Page,
  config: {
    createdDocumentRootPath: string
    initialDocumentRoots: DocumentRootSeed[]
    selectedDocumentRootPath: string | null
  },
) {
  await page.addInitScript((mockConfig) => {
    function buildEntry(documentRootPath: string, title: string, options: EntryOptions = {}): MockEntry {
      const defaultStem = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
      const filename = options.fileName ?? `${defaultStem}.md`
      return {
        path: `${documentRootPath}/${filename}`,
        filename,
        title,
        isA: options.isA ?? 'Note',
        aliases: [],
        belongsTo: [],
        relatedTo: [],
        status: null,
        archived: false,
        modifiedAt: 1700000000,
        createdAt: null,
        fileSize: 256,
        snippet: options.snippet ?? `${title} snippet`,
        wordCount: 12,
        relationships: {},
        outgoingLinks: [],
        properties: {},
        template: null,
        sort: null,
      }
    }


    let registeredFolders = mockConfig.initialDocumentRoots.map(({ label, path }) => ({ label, path }))
    let selectedDocumentRootPath = mockConfig.selectedDocumentRootPath

    const entriesByDocumentRootPath = Object.fromEntries(
      mockConfig.initialDocumentRoots.map((folder) => [
        folder.path,
        folder.documentTitle ? [buildEntry(folder.path, folder.documentTitle)] : [],
      ]),
    ) satisfies Record<string, MockEntry[]>

    const allContent = Object.fromEntries(
      Object.values(entriesByDocumentRootPath)
        .flat()
        .map((entry) => [entry.path, `# ${entry.title}\n\n${entry.snippet}`]),
    )

    localStorage.clear()
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    Object.defineProperty(window, 'prompt', {
      configurable: true,
      value: () => mockConfig.createdDocumentRootPath,
    })

    let ref: Record<string, unknown> | null = null

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      set(value) {
        ref = value as Record<string, unknown>
        ref.load_document_locations = () => ({
          recent_folders: [...registeredFolders],
          selected_root: selectedDocumentRootPath,
        })
        ref.save_document_locations = (args: {
          locations: {
            recent_folders: Array<{ label: string; path: string }>
            selected_root: string | null
          }
        }) => {
          registeredFolders = [...args.locations.recent_folders]
          selectedDocumentRootPath = args.locations.selected_root
          return structuredClone(args.locations)
        }
        ref.check_document_root_exists = (args: { path?: string }) =>
          registeredFolders.some((folder) => folder.path === args.path)
          || args.path === mockConfig.createdDocumentRootPath
        ref.create_document_folder = (args: { targetPath?: string | null }) => {
          if (args.targetPath !== mockConfig.createdDocumentRootPath) {
            throw new Error(`Unexpected empty vault target: ${args.targetPath}`)
          }
          entriesByDocumentRootPath[mockConfig.createdDocumentRootPath] = []
          return mockConfig.createdDocumentRootPath
        }
        ref.list_document_files = (args: { path?: string }) => entriesByDocumentRootPath[args.path ?? selectedDocumentRootPath ?? ''] ?? []
        ref.save_document_source = (args: { path: string; content: string }) => {
          const root = selectedDocumentRootPath ?? ''
          if (!args.path.startsWith(`${root}/`)) throw new Error('Document must belong to selected folder')
          const filename = args.path.slice(root.length + 1)
          const entry = buildEntry(root, filename.replace(/\.md$/u, ''), { fileName: filename })
          entriesByDocumentRootPath[root] = [...(entriesByDocumentRootPath[root] ?? []).filter(existing => existing.path !== args.path), entry]
          allContent[args.path] = args.content
          return args.path
        }
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => allContent
        ref.read_document_source = (args: { path?: string }) => allContent[args.path ?? ''] ?? ''
        ref.get_modified_files = () => []
        ref.get_file_history = () => []
      },
      get() {
        return ref
      },
    })
  }, config)
}

test('keyboard onboarding can create an empty folder and the first document', async ({ page }) => {
  await installEmptyDocumentRootMocks(page, {
    createdDocumentRootPath: '/Users/mock/Documents/Fresh Vault',
    initialDocumentRoots: [],
    selectedDocumentRootPath: null,
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('welcome-screen')).toBeVisible()
  const createFolder = page.getByRole('button', { name: 'Create folder', exact: true })
  await createFolder.focus()
  await expect(createFolder).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('status-folder-trigger')).toContainText('Fresh Vault', { timeout: 5_000 })
  await expectEmptyDocumentRoot(page, '/Users/mock/Documents/Fresh Vault')
  await sendShortcut(page, 'n', ['Control'])
  await expect(untitledNoteRow(page)).toBeVisible({ timeout: 5_000 })
  await expect.poll(() => page.evaluate(async () => {
    const handlers = window.__mockHandlers
    const locations = await handlers?.load_document_locations()
    return handlers?.list_document_files({ path: locations.selected_root })
  })).toEqual([expect.objectContaining({ path: expect.stringMatching(/\/untitled-document-\d+(?:-\d+)?\.md$/iu) })])
})

test('command palette and bottom bar expose folder creation from the active app shell', async ({ page }) => {
  await installEmptyDocumentRootMocks(page, {
    createdDocumentRootPath: '/Users/mock/Documents/Client Vault',
    initialDocumentRoots: [{ label: 'Work Vault', path: '/Users/mock/Work', documentTitle: 'Work Home' }],
    selectedDocumentRootPath: '/Users/mock/Work',
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('button', { name: 'work-home.md', exact: true })).toBeVisible({ timeout: 5_000 })
  await expect(page.getByTestId('status-folder-trigger')).toContainText('Work Vault')

  await openCommandPalette(page)
  expect(await findCommand(page, 'Create Folder…')).toBe(true)
  await page.keyboard.press('Escape')

  const trigger = page.getByTestId('status-folder-trigger')
  await trigger.focus()
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')

  const createEmptyItem = page.getByRole('dialog').getByRole('button', { name: 'Create folder', exact: true })
  await createEmptyItem.focus()
  await expect(createEmptyItem).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(trigger).toContainText('Client Vault')
  await expectEmptyDocumentRoot(page, '/Users/mock/Documents/Client Vault')
  await sendShortcut(page, 'n', ['Control'])
  await expect(untitledNoteRow(page)).toBeVisible({ timeout: 5_000 })
  await expect.poll(() => page.evaluate(async () => {
    const handlers = window.__mockHandlers
    const locations = await handlers?.load_document_locations()
    return handlers?.list_document_files({ path: locations.selected_root })
  })).toEqual([expect.objectContaining({ path: expect.stringMatching(/\/untitled-document-\d+(?:-\d+)?\.md$/iu) })])
})
