import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { test, expect, type Page } from '@playwright/test'
import { executeCommand, openCommandPalette, sendShortcut } from './helpers'
import { createFixtureDocumentRootCopy, openFixtureDocumentRoot, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'

let tempDocumentRoot: string

function seedBodyTemplateTypeEntry(documentRootPath: string, typeName: string, template: string): void {
  const fixtureFiles = new FixtureDocumentFiles(documentRootPath)
  const slug = typeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'type'
  const body = [
    '---',
    'type: Type',
    '---',
    '',
    `# ${typeName}`,
    '',
    template,
  ].join('\n')
  fixtureFiles.write(fixtureFiles.resolvePath(`${slug}.md`), body)
}

async function openTestDocumentRoot(page: Page): Promise<void> {
  await openFixtureDocumentRoot(page, tempDocumentRoot)
}

async function selectSection(page: Page, label: string): Promise<void> {
  await page.locator('aside').getByText(label, { exact: true }).first().click()
}

async function createNoteFromListHeader(page: Page): Promise<void> {
  await page.locator('button[title="New document"]').click()
}

function untitledRow(page: Page, typeLabel: 'project' | 'note' | 'event' | 'procedure') {
  const titles = {
    project: /^Untitled project(?: \d+)?$/i,
    note: /^Untitled note(?: \d+)?$/i,
    event: /^Untitled event(?: \d+)?$/i,
    procedure: /^Untitled procedure(?: \d+)?$/i,
  }
  return page.getByText(titles[typeLabel]).first()
}

type EmptyHeadingState = {
  activeElement: string
  contentType: string | null
  editorFocused: boolean
  placeholder: string | null
}

function capturePageErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

async function readEmptyHeadingState(page: Page): Promise<EmptyHeadingState> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null
    const firstBlock = document.querySelector('.bn-block-content') as HTMLElement | null
    const inlineHeading = firstBlock?.querySelector('.bn-inline-content') as HTMLElement | null
    const editorFocused = Boolean(active?.isContentEditable || active?.closest('[contenteditable="true"]'))
    return {
      activeElement: editorFocused
        ? 'editor'
        : `${active?.tagName ?? 'none'}:${active?.getAttribute('role') ?? 'no-role'}:${active?.getAttribute('data-testid') ?? 'no-testid'}`,
      contentType: firstBlock?.getAttribute('data-content-type') ?? null,
      editorFocused,
      placeholder: inlineHeading ? getComputedStyle(inlineHeading, '::before').content : null,
    }
  })
}

function hasExpectedTitlePlaceholder(placeholder: string | null): boolean {
  return placeholder === '"Heading"' || placeholder === '"Title"'
}

async function expectReadyEmptyTitleHeading(page: Page): Promise<void> {
  await expect.poll(async () => {
    const state = await readEmptyHeadingState(page)
    return {
      activeElement: state.activeElement,
      contentType: state.contentType,
      editorFocused: state.editorFocused,
      titlePlaceholder: hasExpectedTitlePlaceholder(state.placeholder),
    }
  }, {
    timeout: 5_000,
  }).toEqual({ activeElement: 'editor', contentType: 'heading', editorFocused: true, titlePlaceholder: true })
}

async function expectUntitledNoteWithoutCrash(
  page: Page,
  typeLabel: 'project' | 'note' | 'event' | 'procedure',
  createNote: () => Promise<void>,
): Promise<void> {
  const errors = capturePageErrors(page)

  await createNote()
  await expect(untitledRow(page, typeLabel)).toBeVisible({ timeout: 5_000 })
  await expectReadyEmptyTitleHeading(page)

  expect(errors).toEqual([])
}

test.describe('Create note crash fix', () => {
  test.beforeEach(() => {
    tempDocumentRoot = createFixtureDocumentRootCopy()
  })

  test.afterEach(() => {
    removeFixtureDocumentRootCopy(tempDocumentRoot)
  })

  test('clicking + next to a type section creates a note without crashing @smoke', async ({ page }) => {
    await openTestDocumentRoot(page)
    await selectSection(page, 'Projects')
    await expectUntitledNoteWithoutCrash(page, 'project', async () => {
      await createNoteFromListHeader(page)
    })
  })

  test('Cmd+N creates a note without crashing @smoke', async ({ page }) => {
    await openTestDocumentRoot(page)
    await expectUntitledNoteWithoutCrash(page, 'note', async () => {
      await page.waitForTimeout(300)
      await page.locator('body').click()
      await sendShortcut(page, 'n', ['Control'])
    })
  })

  test('creating note for custom type does not crash', async ({ page }) => {
    await openTestDocumentRoot(page)
    await selectSection(page, 'Events')
    await expectUntitledNoteWithoutCrash(page, 'event', async () => {
      await createNoteFromListHeader(page)
    })
  })

  test('command palette creates typed notes from a Type body template @smoke', async ({ page }) => {
    seedBodyTemplateTypeEntry(tempDocumentRoot, 'Procedure', '## Checklist\n\n- first step\n- [[Alpha Project]]\n- unmatched [link')
    await openTestDocumentRoot(page)
    await expectUntitledNoteWithoutCrash(page, 'procedure', async () => {
      await openCommandPalette(page)
      await executeCommand(page, 'new procedure')
    })

    await openCommandPalette(page)
    await executeCommand(page, 'Toggle Raw')
    const rawEditor = page.locator('.cm-content')
    await expect(rawEditor).toContainText('## Checklist')
    await expect(rawEditor).toContainText('[[Alpha Project]]')
  })
})
