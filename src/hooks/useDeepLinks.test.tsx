import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri } from '../mock-tauri/index'
import { useDeepLinks } from './useDeepLinks'
import type { FileEntry } from '../types'
import type { DeepLinkDocumentRoot } from '../utils/deepLinks'

const { getCurrent, onOpenUrl, writeClipboardText } = vi.hoisted(() => ({
  getCurrent: vi.fn(),
  onOpenUrl: vi.fn(),
  writeClipboardText: vi.fn(),
}))

vi.mock('../utils/clipboardText', () => ({ writeClipboardText }))

vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-deep-link', () => ({
  getCurrent,
  onOpenUrl,
}))

const personalDocumentRoot: DeepLinkDocumentRoot = { label: 'Personal', path: '/personal' }
const teamDocumentRoot: DeepLinkDocumentRoot = { label: 'Team', path: '/team' }

class BroadcastChannelMock {
  static channels: BroadcastChannelMock[] = []

  onmessage: ((event: MessageEvent<unknown>) => void) | null = null

  constructor(readonly name: string) {
    BroadcastChannelMock.channels.push(this)
  }

  close() {
    BroadcastChannelMock.channels = BroadcastChannelMock.channels.filter((channel) => channel !== this)
  }

  postMessage(message: unknown) {
    for (const channel of BroadcastChannelMock.channels) {
      if (channel === this || channel.name !== this.name) continue
      channel.onmessage?.(new MessageEvent('message', { data: message }))
    }
  }
}

function makeEntry(path: string, documentRoot: DeepLinkDocumentRoot, title = 'Note'): FileEntry {
  const label = documentRoot.label ?? 'Folder'
  return {
    path,
    filename: path.split('/').at(-1) ?? 'note.md',
    title,
    workspace: {
      id: label.toLowerCase(),
      label,
      alias: label.toLowerCase(),
      path: documentRoot.path,
      shortLabel: label.slice(0, 2).toUpperCase(),
      color: null,
      icon: null,
      available: true,
    },
  } as FileEntry
}

function renderDeepLinks(overrides: Partial<Parameters<typeof useDeepLinks>[0]> = {}) {
  return renderHook(() => useDeepLinks({
    activeEntry: null,
    currentDocumentRootPath: personalDocumentRoot.path,
    enabled: true,
    entries: [] as FileEntry[],
    isDocumentContentLoading: false,
    onSelectDocument: vi.fn(),
    onSwitchDocumentRoot: vi.fn(),
    reloadDocumentRoot: vi.fn().mockResolvedValue([]),
    setToastMessage: vi.fn(),
    documentRootListLoaded: true,
    documentRoots: [personalDocumentRoot],
    ...overrides,
  }))
}

function waitForDeepLinkFallback() {
  return new Promise((resolve) => window.setTimeout(resolve, 300))
}

describe('useDeepLinks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
    getCurrent.mockResolvedValue(null)
    onOpenUrl.mockResolvedValue(vi.fn())
    writeClipboardText.mockResolvedValue(undefined)
    BroadcastChannelMock.channels = []
    vi.stubGlobal('BroadcastChannel', BroadcastChannelMock)
    vi.spyOn(window, 'focus').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('swallows stale native deep-link unlisten failures on unmount', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const stopListening = vi.fn(() => {
      throw new TypeError("undefined is not an object (evaluating 'listeners[eventId].handlerId')")
    })
    onOpenUrl.mockResolvedValue(stopListening)

    const { unmount } = renderDeepLinks()

    await waitFor(() => expect(onOpenUrl).toHaveBeenCalledOnce())

    expect(() => unmount()).not.toThrow()
    await waitFor(() => expect(stopListening).toHaveBeenCalledOnce())
  })

  it('routes deep links to the already-open folder window that owns the target folder', async () => {
    const personalSwitchDocumentRoot = vi.fn()
    const teamEntry = makeEntry('/team/notes/roadmap.md', teamDocumentRoot, 'Roadmap')
    const teamSelectDocument = vi.fn()
    const documentRoots = [personalDocumentRoot, teamDocumentRoot]

    const personal = renderDeepLinks({
      currentDocumentRootPath: personalDocumentRoot.path,
      onSwitchDocumentRoot: personalSwitchDocumentRoot,
      documentRoots,
    })
    renderDeepLinks({
      currentDocumentRootPath: teamDocumentRoot.path,
      entries: [teamEntry],
      onSelectDocument: teamSelectDocument,
      documentRoots,
    })

    act(() => {
      personal.result.current.openDeepLink('ink://team/notes/roadmap.md')
    })

    await waitFor(() => expect(teamSelectDocument).toHaveBeenCalledWith(teamEntry))
    await waitForDeepLinkFallback()
    expect(personalSwitchDocumentRoot).not.toHaveBeenCalled()
  })

  it('waits for document loading to finish before opening a queued deep link', async () => {
    const entry = makeEntry('/personal/notes/ready.md', personalDocumentRoot, 'Ready')
    const onSelectDocument = vi.fn()
    const options = { entries: [entry], isDocumentContentLoading: true, onSelectDocument }
    const { result, rerender } = renderDeepLinks(options)

    await act(async () => {
      result.current.openDeepLink('ink://personal/notes/ready.md')
    })
    expect(onSelectDocument).not.toHaveBeenCalled()

    options.isDocumentContentLoading = false
    rerender()
    await waitFor(() => expect(onSelectDocument).toHaveBeenCalledWith(entry))
  })

  it.each(['en', 'zh-CN'] as const)('copies and opens an unregistered current folder independently of locale %s', async (locale) => {
    const documentRoot = { label: 'Local', path: '/scratch' }
    const entry = makeEntry('/scratch/notes/local.md', documentRoot)
    const onSelectDocument = vi.fn()
    const onSwitchDocumentRoot = vi.fn()
    const { result } = renderDeepLinks({
      currentDocumentRootPath: documentRoot.path,
      documentRoots: [],
      entries: [entry],
      locale,
      onSelectDocument,
      onSwitchDocumentRoot,
    })

    act(() => result.current.copyEntryDeepLink(entry))
    await waitFor(() => expect(writeClipboardText).toHaveBeenCalledWith('ink://current-folder/notes/local.md'))
    act(() => result.current.openDeepLink('ink://current-folder/notes/local.md'))
    await waitFor(() => expect(onSelectDocument).toHaveBeenCalledWith(entry))
    expect(onSwitchDocumentRoot).not.toHaveBeenCalled()
  })

  it('falls back to switching folders when no matching window claims the deep link', async () => {
    const switchDocumentRoot = vi.fn()

    const { result } = renderDeepLinks({
      currentDocumentRootPath: personalDocumentRoot.path,
      onSwitchDocumentRoot: switchDocumentRoot,
      documentRoots: [personalDocumentRoot, teamDocumentRoot],
    })

    act(() => {
      result.current.openDeepLink('ink://team/notes/roadmap.md')
    })

    await waitFor(() => expect(switchDocumentRoot).toHaveBeenCalledWith(teamDocumentRoot.path), { timeout: 1_000 })
  })
})
