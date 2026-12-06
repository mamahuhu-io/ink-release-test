import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_STORAGE_KEYS } from '../constants/appStorage'

const MISSING_DOCUMENT_ROOT_PATH = '/vault/missing'

type MockArgs = Record<string, unknown> | undefined
type MockOverride = unknown | ((args?: MockArgs) => unknown)

// localStorage mock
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

const mockInvokeFn = vi.fn()

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (...args: unknown[]) => mockInvokeFn(...args),
}))


vi.mock('../utils/folderPicker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/folderPicker')>()
  return {
    ...actual,
    pickFolder: vi.fn(),
  }
})

import { NativeFolderPickerBlockedError, pickFolder } from '../utils/folderPicker'
import { useOnboarding } from './useOnboarding'

function mockCommands(overrides: Record<string, MockOverride> = {}) {
  mockInvokeFn.mockImplementation(async (cmd: string, args?: MockArgs) => {
    const override = Reflect.get(overrides, cmd) as MockOverride | undefined
    if (typeof override === 'function') {
      return override(args)
    }
    if (override !== undefined) {
      return override
    }
    if (cmd === 'check_document_root_exists') return false
    return null
  })
}

async function renderOnboarding(
  initialDocumentRootPath = MISSING_DOCUMENT_ROOT_PATH,
  registerFolder?: (
    documentRootPath: string,
    label: string,
    options?: { verifyAvailability?: boolean },
  ) => Promise<void>,
) {
  const rendered = renderHook(() => useOnboarding(
    initialDocumentRootPath,
    {
      registerFolder,
    },
  ))
  await waitFor(() => {
    expect(rendered.result.current.state.status).not.toBe('loading')
  })
  return rendered
}

async function expectStatus(
  result: { current: ReturnType<typeof useOnboarding> },
  status: 'ready' | 'welcome' | 'folder-missing',
) {
  await waitFor(() => {
    expect(result.current.state.status).toBe(status)
  })
}

async function expectCancelledPickerLeavesWelcome(
  action: (onboarding: ReturnType<typeof useOnboarding>) => Promise<void>,
) {
  mockCommands()
  vi.mocked(pickFolder).mockResolvedValue(null)

  const { result } = await renderOnboarding()

  await expectStatus(result, 'welcome')
  await act(async () => {
    await action(result.current)
  })

  expect(result.current.state.status).toBe('welcome')
}

describe('useOnboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('transitions to ready when the document root already exists', async () => {
    mockCommands({ check_document_root_exists: true })

    const { result } = await renderOnboarding('/vault/path')

    expect(result.current.state).toEqual({ status: 'ready', documentRootPath: '/vault/path' })
  })

  it('shows welcome for no selection even when a folder existence mock returns true', async () => {
    mockCommands({ check_document_root_exists: true })
    const { result } = await renderOnboarding('')
    expect(result.current.state.status).toBe('welcome')
    expect(mockInvokeFn).not.toHaveBeenCalledWith('check_document_root_exists', { path: '' })
  })

  it('does not resolve an implicit starter path when no folder is selected', async () => {
    mockCommands({ get_default_vault_path: () => { throw new Error('Unavailable') } })
    const { result } = await renderOnboarding('')
    expect(result.current.state.status).toBe('welcome')
    expect(mockInvokeFn).not.toHaveBeenCalledWith('get_default_vault_path', {})
  })

  it('stays loading until the initial document root path has been resolved', async () => {
    localStorage.setItem(APP_STORAGE_KEYS.welcomeDismissed, '1')
    mockCommands({
      check_document_root_exists: (args?: MockArgs) => (args as { path?: string } | undefined)?.path === '/vault/path',
    })

    const rendered = renderHook(
      ({ initialDocumentRootPath, initialDocumentRootResolved }) => useOnboarding(initialDocumentRootPath, undefined, initialDocumentRootResolved),
      { initialProps: { initialDocumentRootPath: '', initialDocumentRootResolved: false } },
    )

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(rendered.result.current.state).toEqual({ status: 'loading' })

    rendered.rerender({ initialDocumentRootPath: '/vault/path', initialDocumentRootResolved: true })

    await waitFor(() => {
      expect(rendered.result.current.state).toEqual({ status: 'ready', documentRootPath: '/vault/path' })
    })
  })

  it('shows the welcome screen when the document root does not exist', async () => {
    mockCommands()

    const { result } = await renderOnboarding()

    expect(result.current.state).toEqual({ status: 'welcome' })
  })

  it('shows folder-missing when a previously configured active document root is missing', async () => {
    localStorage.setItem(APP_STORAGE_KEYS.welcomeDismissed, '1')
    mockCommands({
      load_document_locations: {
        recent_folders: [{ label: 'Old Vault', path: '/vault/deleted' }],
        selected_root: '/vault/deleted',

      },
    })

    const { result } = await renderOnboarding('/vault/deleted')

    expect(result.current.state).toEqual({
      status: 'folder-missing',
      documentRootPath: '/vault/deleted',
    })
  })

  it('shows welcome instead of folder-missing when no persisted active document root matches the missing path', async () => {
    localStorage.setItem(APP_STORAGE_KEYS.welcomeDismissed, '1')
    mockCommands({
      load_document_locations: {
        recent_folders: [],
        selected_root: null,

      },
    })

    const { result } = await renderOnboarding('/vault/deleted')

    expect(result.current.state).toEqual({ status: 'welcome' })
  })

  it('clears the persisted active document root when the saved path no longer exists', async () => {
    localStorage.setItem(APP_STORAGE_KEYS.welcomeDismissed, '1')
    mockCommands({
      load_document_locations: {
        recent_folders: [{ label: 'Old Vault', path: '/vault/deleted' }],
        selected_root: '/vault/deleted',

      },
      save_document_locations: null,
    })

    const { result } = await renderOnboarding('/vault/deleted')

    await expectStatus(result, 'folder-missing')
    expect(mockInvokeFn).toHaveBeenCalledWith('save_document_locations', {
      expectedFolders: [{ label: 'Old Vault', path: '/vault/deleted' }],
      updateSelection: true,
      selectionCondition: '/vault/deleted',
      locations: {
        recent_folders: [{ label: 'Old Vault', path: '/vault/deleted' }],
        selected_root: null,

      },
    })
  })

  it('creates a new empty document root and transitions to ready', async () => {
    mockCommands({
      create_document_folder: (args?: MockArgs) => (args as { targetPath: string }).targetPath,
    })
    vi.mocked(pickFolder).mockResolvedValue('/new/vault')

    const { result } = await renderOnboarding()

    await expectStatus(result, 'welcome')
    await act(async () => {
      await result.current.handleCreateFolder()
    })

    expect(result.current.state).toEqual({ status: 'ready', documentRootPath: '/new/vault' })
    expect(localStorage.getItem(APP_STORAGE_KEYS.welcomeDismissed)).toBe('1')
  })

  it('does nothing when the empty-document root picker is cancelled', async () => {
    await expectCancelledPickerLeavesWelcome(async (onboarding) => {
      await onboarding.handleCreateFolder()
    })
  })

  it('opens an existing folder and transitions to ready', async () => {
    const registerFolder = vi.fn().mockResolvedValue(undefined)
    mockCommands()
    vi.mocked(pickFolder).mockResolvedValue('/selected/folder')

    const { result } = await renderOnboarding(MISSING_DOCUMENT_ROOT_PATH, registerFolder)

    await expectStatus(result, 'welcome')
    await act(async () => {
      await result.current.handleOpenFolder()
    })

    expect(result.current.state).toEqual({ status: 'ready', documentRootPath: '/selected/folder' })
    expect(registerFolder).toHaveBeenCalledWith('/selected/folder', 'folder')
    expect(localStorage.getItem(APP_STORAGE_KEYS.welcomeDismissed)).toBe('1')
  })

  it('shows a visible error when document root registration fails during onboarding', async () => {
    const registerFolder = vi.fn().mockRejectedValue(new Error('Failed to write vault list'))
    mockCommands()
    vi.mocked(pickFolder).mockResolvedValue('/selected/folder')

    const { result } = await renderOnboarding(MISSING_DOCUMENT_ROOT_PATH, registerFolder)

    await expectStatus(result, 'welcome')
    await act(async () => {
      await result.current.handleOpenFolder()
    })

    expect(result.current.state).toEqual({ status: 'welcome' })
    expect(result.current.error).toBe('Could not open folder: Failed to write vault list')
  })

  it('does nothing when the open-folder picker is cancelled', async () => {
    await expectCancelledPickerLeavesWelcome(async (onboarding) => {
      await onboarding.handleOpenFolder()
    })
  })

  it('shows the restart-required picker message instead of crashing the welcome flow', async () => {
    mockCommands()
    vi.mocked(pickFolder).mockRejectedValue(new NativeFolderPickerBlockedError())

    const { result } = await renderOnboarding()

    await expectStatus(result, 'welcome')
    await act(async () => {
      await result.current.handleOpenFolder()
    })

    expect(result.current.error).toBe(
      'Ink needs a restart before macOS can open another folder picker. Restart to apply the downloaded update and try again.',
    )
    expect(result.current.state.status).toBe('welcome')
  })

  it('marks the welcome screen dismissed and keeps the initial document root path', async () => {
    mockCommands()

    const { result } = await renderOnboarding()

    await expectStatus(result, 'welcome')
    act(() => {
      result.current.handleDismiss()
    })

    expect(result.current.state).toEqual({ status: 'ready', documentRootPath: MISSING_DOCUMENT_ROOT_PATH })
    expect(localStorage.getItem(APP_STORAGE_KEYS.welcomeDismissed)).toBe('1')
  })

  it('falls back to ready if onboarding commands fail', async () => {
    mockInvokeFn.mockRejectedValue(new Error('command not found'))

    const { result } = await renderOnboarding('/vault/path')

    expect(result.current.state).toEqual({ status: 'ready', documentRootPath: '/vault/path' })
  })
})
