import { FixtureDocumentFiles } from '../helpers/fixtureDocumentFiles'
import { test, expect, type Page } from '@playwright/test'
import { createFixtureDocumentRootCopy, openFixtureDocumentRootDesktopHarness, removeFixtureDocumentRootCopy } from '../helpers/fixtureDocumentRoot'
import { triggerMenuCommand } from './testBridge'
import { reloadFixtureDocuments } from '../helpers/fixtureDocumentNavigation'

interface CreateNoteProbe {
  createCalls: string[]
  startedCreateCalls: string[]
  getBeforeCreate: string[]
  activeCreateCount: number
  maxConcurrentCreates: number
}

interface ProbeWindow {
  __mockHandlers?: Record<string, (args?: unknown) => unknown>
  __createNoteBackingFileProbe?: CreateNoteProbe
}

let tempDocumentRoot: string
let fixtureFiles: FixtureDocumentFiles
const CREATE_NOTE_WRITE_DELAY_MS = 350

async function pinFixtureHandlers(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probeWindow = window as typeof window & ProbeWindow
    const handlers = probeWindow.__mockHandlers
    if (!handlers?.create_document_source || !handlers.read_document_source) {
      throw new Error('Fixture vault handlers are missing create/read commands')
    }

    Object.defineProperty(window, '__mockHandlers', {
      configurable: true,
      get: () => handlers,
      set: (nextHandlers) => Object.assign(handlers, nextHandlers),
    })
  })
}

async function recordCreateNoteCalls(page: Page): Promise<void> {
  await page.evaluate((writeDelayMs) => {
    const probeWindow = window as typeof window & ProbeWindow
    const handlers = probeWindow.__mockHandlers as Record<string, (args?: unknown) => unknown>

    const originalCreate = handlers.create_document_source.bind(handlers)
    const probe: CreateNoteProbe = {
      activeCreateCount: 0,
      createCalls: [],
      getBeforeCreate: [],
      maxConcurrentCreates: 0,
      startedCreateCalls: [],
    }
    probeWindow.__createNoteBackingFileProbe = probe

    handlers.create_document_source = async (args?: unknown) => {
      const filePath = String((args as { path?: unknown } | undefined)?.path ?? '')
      probe.startedCreateCalls.push(filePath)
      probe.activeCreateCount += 1
      probe.maxConcurrentCreates = Math.max(probe.maxConcurrentCreates, probe.activeCreateCount)
      try {
        await new Promise((resolve) => setTimeout(resolve, writeDelayMs))
        return await originalCreate(args)
      } finally {
        probe.activeCreateCount -= 1
        probe.createCalls.push(filePath)
      }
    }
  }, CREATE_NOTE_WRITE_DELAY_MS)
}

async function rejectReadsBeforeCreate(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probeWindow = window as typeof window & ProbeWindow
    const handlers = probeWindow.__mockHandlers as Record<string, (args?: unknown) => unknown>
    const originalGet = handlers.read_document_source.bind(handlers)
    const probe = probeWindow.__createNoteBackingFileProbe as CreateNoteProbe

    handlers.read_document_source = (args?: unknown) => {
      const filePath = String((args as { path?: unknown } | undefined)?.path ?? '')
      if (filePath.includes('untitled-document-') && !probe.createCalls.includes(filePath)) {
        probe.getBeforeCreate.push(filePath)
        throw new Error(`File does not exist: ${filePath}`)
      }
      return originalGet(args)
    }
  })
}

async function installCreateNoteBackingFileProbe(page: Page): Promise<void> {
  await pinFixtureHandlers(page)
  await recordCreateNoteCalls(page)
  await rejectReadsBeforeCreate(page)
}

async function readProbe(page: Page): Promise<CreateNoteProbe> {
  return page.evaluate(() => {
    const probeWindow = window as typeof window & ProbeWindow
    return probeWindow.__createNoteBackingFileProbe ?? {
      activeCreateCount: 0,
      createCalls: [],
      getBeforeCreate: [],
      maxConcurrentCreates: 0,
      startedCreateCalls: [],
    }
  })
}

async function dispatchMenuCommandBurst(page: Page, commandId: string, count: number): Promise<void> {
  await page.waitForFunction(
    () => typeof window.__inkTest?.dispatchBrowserMenuCommand === 'function',
    undefined,
    { timeout: 5_000 },
  )
  await page.evaluate(({ commandId: id, count: commandCount }) => {
    const testWindow = window as typeof window & {
      __inkTest?: { dispatchBrowserMenuCommand?: (commandId: string) => void }
    }
    const dispatchBrowserMenuCommand = testWindow.__inkTest?.dispatchBrowserMenuCommand
    if (typeof dispatchBrowserMenuCommand !== 'function') {
      throw new Error('Ink test bridge is missing dispatchBrowserMenuCommand')
    }
    for (let index = 0; index < commandCount; index += 1) {
      dispatchBrowserMenuCommand(id)
    }
  }, { commandId, count })
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  tempDocumentRoot = createFixtureDocumentRootCopy()
  fixtureFiles = new FixtureDocumentFiles(tempDocumentRoot)
  await openFixtureDocumentRootDesktopHarness(page, tempDocumentRoot)
  await installCreateNoteBackingFileProbe(page)
})

test.afterEach(() => {
  removeFixtureDocumentRootCopy(tempDocumentRoot)
})

test('@smoke creating a note writes its backing file before reload can read it', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await triggerMenuCommand(page, "file-new-document")
  await reloadFixtureDocuments(page)

  await expect(page.getByRole('tab', { selected: true })).toContainText(/untitled-document-\d+/i, {
    timeout: 5_000,
  })
  await expect.poll(() => readProbe(page), { timeout: 5_000 }).toMatchObject({
    createCalls: [expect.stringMatching(/untitled-document-\d+\.md$/)],
    getBeforeCreate: [],
  })

  const { createCalls, getBeforeCreate } = await readProbe(page)
  expect(getBeforeCreate).toEqual([])
  expect(errors.filter((message) => message.includes('File does not exist'))).toEqual([])
  expect(fixtureFiles.read(createCalls[0])).toBe('')
  expect(fixtureFiles.read(createCalls[0])).not.toContain('---')
})

test('@smoke rapid note creation waits for each backing file write', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await dispatchMenuCommandBurst(page, "file-new-document", 2)

  await expect.poll(() => readProbe(page), { timeout: 7_000 }).toMatchObject({
    createCalls: [
      expect.stringMatching(/untitled-document-\d+\.md$/),
      expect.stringMatching(/untitled-document-\d+(?:-\d+)?\.md$/),
    ],
    getBeforeCreate: [],
    maxConcurrentCreates: 1,
    startedCreateCalls: [
      expect.stringMatching(/untitled-document-\d+\.md$/),
      expect.stringMatching(/untitled-document-\d+(?:-\d+)?\.md$/),
    ],
  })

  const { createCalls, getBeforeCreate, maxConcurrentCreates } = await readProbe(page)
  expect(new Set(createCalls).size).toBe(2)
  expect(getBeforeCreate).toEqual([])
  expect(maxConcurrentCreates).toBe(1)
  expect(errors.filter((message) => message.includes('#185') || message.includes('Maximum update depth'))).toEqual([])
})
