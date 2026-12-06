import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDocumentWindowUrl, buildRuntimeDocumentWindowUrl, openDocumentInNewWindow } from './openDocumentWindow'
import { isTauri } from '../mock-tauri/index'
import { shouldUseCustomWindowChrome } from './platform'
import desktopCapability from '../../src-tauri/capabilities/default.json'

const webviewWindowCalls = vi.fn()
const localStorageMock = (() => {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
  }
})()

Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })

vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(),
}))

vi.mock('./platform', () => ({
  shouldUseCustomWindowChrome: vi.fn(),
}))

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  WebviewWindow: class MockWebviewWindow {
    constructor(label: string, options: unknown) {
      webviewWindowCalls(label, options)
    }
  },
}))

vi.mock('@tauri-apps/api/dpi', () => ({
  LogicalPosition: class MockLogicalPosition {
    constructor(public x: number, public y: number) {}
  },
}))

function expectDocumentWindowRoute(parsed: URL): void {
  expect(parsed.pathname).toBe('/')
  expect(parsed.searchParams.get('window')).toBe('document')
  expect(parsed.searchParams.get('path')).toBe('/vault/Folder/My Note.md')
  expect(parsed.searchParams.get('documentRootPath')).toBe('/Users/example/Ink Vault')
  expect(parsed.searchParams.get('title')).toBe('AI / ML')
}

describe('openNoteWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-14T16:00:00Z'))
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(shouldUseCustomWindowChrome).mockReturnValue(false)
    localStorage.clear()
  })

  it('builds a root-app route that preserves the note window params', () => {
    const url = buildDocumentWindowUrl('/vault/Folder/My Note.md', '/Users/example/Ink Vault', 'AI / ML')
    const parsed = new URL(url, 'https://ink.localhost')

    expectDocumentWindowRoute(parsed)
  })

  it('resolves the runtime route against the current app origin', () => {
    const url = buildRuntimeDocumentWindowUrl('/vault/Folder/My Note.md', '/Users/example/Ink Vault', 'AI / ML')
    const parsed = new URL(url)

    expect(parsed.origin).toBe(window.location.origin)
    expectDocumentWindowRoute(parsed)
  })

  it('does nothing outside Tauri', async () => {
    await openDocumentInNewWindow('/vault/test.md', '/vault', 'Test Note')

    expect(webviewWindowCalls).not.toHaveBeenCalled()
  })

  it('opens a new Tauri window with the encoded note route', async () => {
    vi.mocked(isTauri).mockReturnValue(true)

    await openDocumentInNewWindow('/vault/Folder/My Note.md', '/Users/example/Ink Vault', 'AI / ML')
    const expectedUrl = `${window.location.origin}/?window=document&path=%2Fvault%2FFolder%2FMy+Note.md&documentRootPath=%2FUsers%2Fexample%2FInk+Vault&title=AI+%2F+ML&windowLabel=document-1776182400000`

    expect(webviewWindowCalls).toHaveBeenCalledWith(
      "document-1776182400000",
      expect.objectContaining({
        url: expectedUrl,
        title: 'AI / ML',
        width: 800,
        height: 700,
        resizable: true,
        titleBarStyle: 'overlay',
        trafficLightPosition: expect.objectContaining({ x: 18, y: 24 }),
        hiddenTitle: true,
        decorations: true,
      }),
    )
    const createdLabel = String(webviewWindowCalls.mock.calls.at(-1)?.[0])
    const windowPrefix = createdLabel.slice(0, createdLabel.lastIndexOf('-') + 1)
    expect(desktopCapability.windows).toContain(`${windowPrefix}*`)
    expect(desktopCapability.windows).not.toContain('*')
    expect(JSON.parse(localStorage.getItem("ink:document-window:document-1776182400000") ?? '{}')).toEqual({
      filePath: '/vault/Folder/My Note.md',
      documentRootPath: '/Users/example/Ink Vault',
      documentTitle: 'AI / ML',
    })
  })

  it('drops native decorations when custom desktop chrome is active', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(shouldUseCustomWindowChrome).mockReturnValue(true)

    await openDocumentInNewWindow('/vault/linux.md', '/vault', 'Linux Note')

    expect(webviewWindowCalls).toHaveBeenCalledWith(
      "document-1776182400000",
      expect.objectContaining({
        decorations: false,
      }),
    )
  })
})
