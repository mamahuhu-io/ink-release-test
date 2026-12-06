import { test, expect, type Page } from '@playwright/test'

interface StaleStarterPaths {
  gettingStartedPath: string
  personalDocumentRootPath: string
  workDocumentRootPath: string
}

function buildPaths(): StaleStarterPaths {
  return {
    gettingStartedPath: '/Users/mock/Documents/Getting Started',
    personalDocumentRootPath: '/Users/mock/Personal',
    workDocumentRootPath: '/Users/mock/Work',
  }
}

async function installStaleStarterMocks(page: Page) {
  const paths = buildPaths()

  await page.addInitScript((data: StaleStarterPaths) => {
    localStorage.clear()
    localStorage.setItem('ink:claude-code-onboarding-dismissed', '1')

    let locations = {
      recent_folders: [
        { label: 'Getting Started', path: data.gettingStartedPath },
        { label: 'Work Vault', path: data.workDocumentRootPath },
        { label: 'Personal Vault', path: data.personalDocumentRootPath },
      ],
      selected_root: data.workDocumentRootPath,
    }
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
        ref.check_document_root_exists = (args: { path?: string }) =>
          args?.path === data.workDocumentRootPath || args?.path === data.personalDocumentRootPath
        ref.list_document_files = (args: { path?: string }) => {
          if (args?.path === data.workDocumentRootPath) {
            return [{
              path: `${data.workDocumentRootPath}/work-home.md`,
              filename: 'work-home.md',
              title: 'Work Home',
              isA: 'Note',
              aliases: [],
              belongsTo: [],
              relatedTo: [],
              status: null,
              archived: false,
              modifiedAt: 1700000000,
              createdAt: null,
              fileSize: 256,
              snippet: 'Work Home snippet',
              wordCount: 12,
              relationships: {},
              outgoingLinks: [],
              properties: {},
              template: null,
              sort: null,
            }]
          }

          if (args?.path === data.personalDocumentRootPath) {
            return [{
              path: `${data.personalDocumentRootPath}/personal-home.md`,
              filename: 'personal-home.md',
              title: 'Personal Home',
              isA: 'Note',
              aliases: [],
              belongsTo: [],
              relatedTo: [],
              status: null,
              archived: false,
              modifiedAt: 1700000000,
              createdAt: null,
              fileSize: 256,
              snippet: 'Personal Home snippet',
              wordCount: 12,
              relationships: {},
              outgoingLinks: [],
              properties: {},
              template: null,
              sort: null,
            }]
          }

          return []
        }
        ref.list_document_folders = () => []
        ref.list_views = () => []
        ref.get_all_content = () => ({
          [`${data.workDocumentRootPath}/work-home.md`]: '# Work Home\n\nWork Home snippet',
          [`${data.personalDocumentRootPath}/personal-home.md`]: '# Personal Home\n\nPersonal Home snippet',
        })
        ref.read_document_source = (args: { path?: string }) => {
          if (args?.path === `${data.workDocumentRootPath}/work-home.md`) {
            return '# Work Home\n\nWork Home snippet'
          }

          if (args?.path === `${data.personalDocumentRootPath}/personal-home.md`) {
            return '# Personal Home\n\nPersonal Home snippet'
          }

          return ''
        }
        ref.get_modified_files = () => []
        ref.get_file_history = () => []
      },
      get() {
        return ref
      },
    })
  }, paths)
}

test('explicitly registered Getting Started stays listed without selecting its missing root @smoke', async ({ page }) => {
  await installStaleStarterMocks(page)

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const trigger = page.getByTestId('status-folder-trigger')
  await expect(trigger).toContainText('Work Vault')

  await trigger.focus()
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('folder-menu-item-Getting Started')).toBeVisible()
  await expect(trigger).toContainText('Work Vault')
  await expect(page.getByTestId('folder-menu-item-Work Vault')).toBeVisible()
  await expect(page.getByTestId('folder-menu-item-Personal Vault')).toBeVisible()
  await page.getByTestId('folder-menu-item-Personal Vault').click()
  await expect(trigger).toContainText('Personal Vault')
  await expect(page.getByRole('button', { name: 'personal-home.md', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'work-home.md', exact: true })).toHaveCount(0)
})
