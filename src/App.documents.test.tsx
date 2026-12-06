import './App.testSupport'
import { act, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeAll, describe, it, expect, vi } from 'vitest'
import { trackEvent } from './lib/telemetry'

vi.mock('./lib/telemetry', async (importOriginal) => ({
  ...await importOriginal<typeof import('./lib/telemetry')>(),
  trackEvent: vi.fn(),
}))


import { useDocumentChangeBridge } from './hooks/useDocumentChangeBridge'



import * as fileIndex from './hooks/useFileIndex'
import App from './App'
import { preloadEditor } from './lib/editorModule'
import { configureNeighborhoodDocumentRoot, configureNeighborhoodFavoritesDocumentRoot, registerAppTestSetup, render, mockCommandResults, mockEntries, expectedDefaultDocumentRootPath, SLOW_APP_READY_TIMEOUT_MS } from './App.testSupport'

registerAppTestSetup()

beforeAll(async () => {
  await preloadEditor()
})

describe('App document navigation', () => {
  it('records sidebar draft creation and retains the other file tabs', async () => {
    configureNeighborhoodDocumentRoot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    await screen.findByRole('tab', { name: /alpha.md/ })
    fireEvent.click(screen.getByRole('button', { name: 'beta.md' }))
    await screen.findByRole('tab', { name: /beta.md/ })
    const sidebar = document.querySelector<HTMLElement>('.app__sidebar')
    if (!sidebar) throw new Error('Sidebar was not rendered')
    vi.mocked(trackEvent).mockClear()

    fireEvent.click(within(sidebar).getByRole('button', { name: 'New document', exact: true }))

    await waitFor(() => expect(trackEvent).toHaveBeenCalledWith('document_draft_created', {
      creation_path: 'sidebar',
    }))
    expect(trackEvent).not.toHaveBeenCalledWith('note_created', expect.anything())
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByRole('tab', { name: /alpha.md/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /beta.md/ })).toBeInTheDocument()
  })

  it('renders files instead of knowledge collections', async () => {
    render(<App />)
    expect(await screen.findByRole('button', { name: 'test.md' })).toBeInTheDocument()
    expect(screen.queryByText('Archive')).not.toBeInTheDocument()
    expect(screen.queryByText('Inbox')).not.toBeInTheDocument()
  })

  it('keeps multiple documents open and switches without replacing other tabs', async () => {
    configureNeighborhoodDocumentRoot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    await screen.findByRole('tab', { name: /alpha.md/ })
    fireEvent.click(screen.getByRole('button', { name: 'beta.md' }))
    await screen.findByRole('tab', { name: /beta.md/ })
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    fireEvent.click(screen.getByRole('tab', { name: /alpha.md/ }))
    await waitFor(() => expect(window.__inkTest?.activeTabPath).toBe('/vault/alpha.md'))
    expect(screen.getAllByRole('tab')).toHaveLength(2)
  })

  it('leaves the welcome screen after opening the first document in a new Ink installation', async () => {
    const entry = { ...mockEntries[0], path: `${expectedDefaultDocumentRootPath}/first.md`, filename: 'first.md', title: 'First' }
    localStorage.removeItem('ink:welcome-dismissed')
    mockCommandResults.load_document_locations = { recent_folders: [], selected_root: null }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === expectedDefaultDocumentRootPath
    mockCommandResults.read_file_entry = () => entry
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(entry.path)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open file…' }))
    await waitFor(() => expect(screen.queryByTestId('welcome-screen')).not.toBeInTheDocument())
    expect(await screen.findByRole('tab', { name: /first.md/ })).toHaveAttribute('aria-selected', 'true')
    prompt.mockRestore()
  })

  it('opens an external file beside the current document and retains its folder scope', async () => {
    configureNeighborhoodDocumentRoot()
    const external = { ...mockEntries[0], path: '/other/report.md', filename: 'report.md', title: 'Report' }
    mockCommandResults.read_file_entry = ({ path }: { path: string }) => path === external.path ? external : mockEntries.find(entry => entry.path === path)
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(external.path)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    await screen.findByRole('tab', { name: /alpha.md/ })
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('file-open-document') })
    expect(await screen.findByRole('tab', { name: /report.md/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    expect(screen.getByTestId('status-folder-trigger')).toHaveTextContent('Test Vault')
    expect(vi.mocked(useDocumentChangeBridge).mock.lastCall?.[0].documentRootPath).toBe('/other')
    const bridge = vi.mocked(useDocumentChangeBridge).mock.results.at(-1)?.value as ReturnType<typeof useDocumentChangeBridge>
    await act(async () => { bridge.handleAgentFilesChanged() })
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2))
    expect(screen.getByRole('tab', { name: /report.md/ })).toHaveAttribute('aria-selected', 'true')
    prompt.mockRestore()
  })

  it('checks current unsaved state through an already-started refresh callback', async () => {
    const loader = vi.spyOn(fileIndex, 'useFileIndex')
    try {
      configureNeighborhoodDocumentRoot()
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
      await screen.findByRole('tab', { name: /alpha.md/ })
      const startedRefresh = vi.mocked(useDocumentChangeBridge).mock.lastCall?.[0]
      expect(startedRefresh?.hasUnsavedChanges('/vault/alpha.md')).toBe(false)
      const index = loader.mock.results.at(-1)?.value as ReturnType<typeof fileIndex.useFileIndex>
      await act(async () => { index.trackUnsaved('/vault/alpha.md') })
      expect(startedRefresh?.hasUnsavedChanges('/vault/alpha.md')).toBe(true)
    } finally {
      loader.mockRestore()
    }
  })

  it('opens files with legacy favorite metadata as ordinary documents', async () => {
    configureNeighborhoodFavoritesDocumentRoot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    expect(await screen.findByRole('tab', { name: /alpha.md/ })).toBeInTheDocument()
    expect(screen.queryByText('FAVORITES')).not.toBeInTheDocument()
    expect(screen.queryByText('Related to')).not.toBeInTheDocument()
  })

  it('ignores legacy organization preferences in the document application', async () => {
    localStorage.setItem('ink:vault-config:/vault', JSON.stringify({ inbox: { explicitOrganization: true } }))
    render(<App />)
    await screen.findByRole('button', { name: 'test.md' })
    expect(screen.queryByText('Inbox')).not.toBeInTheDocument()
    expect(screen.queryByTestId("document-list-container")).not.toBeInTheDocument()
  })

  it('blocks legacy organization menu mutations', async () => {
    configureNeighborhoodDocumentRoot()
    const save = vi.fn()
    mockCommandResults.save_document_source = save
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    await screen.findByRole('tab', { name: /alpha.md/ })
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.("document-toggle-organized") })
    expect(save).not.toHaveBeenCalled()
    expect(window.__inkTest?.activeTabPath).toBe('/vault/alpha.md')
  })

  it('closes only the active document through the native menu bridge', async () => {
    configureNeighborhoodDocumentRoot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'alpha.md' }))
    await screen.findByRole('tab', { name: /alpha.md/ })
    fireEvent.click(screen.getByRole('button', { name: 'beta.md' }))
    await screen.findByRole('tab', { name: /beta.md/ })
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('file-close-tab') })
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1))
    expect(window.__inkTest?.activeTabPath).toBe('/vault/alpha.md')
  })

  it('renders status bar', async () => {
    render(<App />)
    // StatusBar should be present
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })
    // The status bar element should exist in the DOM
    const appShell = document.querySelector('.app-shell')
    expect(appShell).toBeInTheDocument()
  })

  it('switches document roots from the bottom bar after onboarding is ready', async () => {
    let resolveSwitchedDocumentRootScan: ((value: typeof mockEntries) => void) | null = null
    const switchedDocumentRootScan = new Promise<typeof mockEntries>((resolve) => {
      resolveSwitchedDocumentRootScan = resolve
    })
    mockCommandResults.load_document_locations = {
      recent_folders: [
        { label: 'Test Vault', path: '/work' },
        { label: 'Work Vault', path: '/vault-2' },
      ],
      selected_root: '/work',

    }
    mockCommandResults.list_document_files = ({ path }: { path?: string } = {}) =>
      path === '/vault-2' ? switchedDocumentRootScan : mockEntries

    render(<App />)

    await waitFor(() => {
      expect(screen.getByTestId('status-folder-trigger')).toHaveTextContent('Test Vault')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Files' }))
    fireEvent.click(screen.getByTestId('folder-menu-item-Work Vault'))

    expect(screen.queryByTestId('sidebar-loading-favorites')).not.toBeInTheDocument()
    expect(screen.queryByTestId('startup-shell-fallback')).not.toBeInTheDocument()
    expect(screen.queryByTestId("document-list-loading-skeleton")).not.toBeInTheDocument()

    await act(async () => {
      resolveSwitchedDocumentRootScan?.(mockEntries)
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(screen.getByTestId('status-folder-trigger')).toHaveTextContent('Work Vault')
    })
  })

  it('clears the Git setup dialog when switching to a Git-enabled document root', async () => {
    mockCommandResults.load_document_locations = {
      recent_folders: [
        { label: 'Missing Git', path: '/work' },
        { label: 'Git Vault', path: '/vault-2' },
      ],
      selected_root: '/work',

    }
    mockCommandResults.is_git_repo = ({ documentRootPath }: { documentRootPath?: string } = {}) => documentRootPath === '/vault-2'

    render(<App />)

    expect(await screen.findByTestId('status-missing-git', {}, { timeout: SLOW_APP_READY_TIMEOUT_MS })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('status-missing-git'))
    expect(await screen.findByText('Enable Git for this folder?')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('status-folder-trigger'))
    fireEvent.click(screen.getByTestId('folder-menu-item-Git Vault'))

    await waitFor(() => {
      expect(screen.getByTestId('status-folder-trigger')).toHaveTextContent('Git Vault')
    })
    await waitFor(() => {
      expect(screen.queryByText('Enable Git for this folder?')).not.toBeInTheDocument()
    })
  })

  it('file tree menu hides the navigation sidebar', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })

    // All panels visible by default
    expect(document.querySelector('.app__sidebar')).toBeInTheDocument()
    expect(document.querySelector(".app__document-list")).not.toBeInTheDocument()

    // Cmd+1 → editor-only
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('view-toggle-sidebar') })
    await waitFor(() => {
      expect(document.querySelector('.app__sidebar')).not.toBeInTheDocument()
      expect(document.querySelector(".app__document-list")).not.toBeInTheDocument()
    })
  })

  it('heading shortcut does not hide the file tree', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })

    fireEvent.keyDown(window, { key: '2', metaKey: true })
    await waitFor(() => {
      expect(document.querySelector('.app__sidebar')).toBeInTheDocument()
      expect(document.querySelector(".app__document-list")).not.toBeInTheDocument()
    })
  })

  it('file tree menu restores navigation without a knowledge list', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })

    // Switch to editor-only first
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('view-toggle-sidebar') })
    await waitFor(() => {
      expect(document.querySelector('.app__sidebar')).not.toBeInTheDocument()
    })

    // Cmd+3 → all panels
    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('view-toggle-sidebar') })
    await waitFor(() => {
      expect(document.querySelector('.app__sidebar')).toBeInTheDocument()
      expect(document.querySelector(".app__document-list")).not.toBeInTheDocument()
    })
  })

  it('updates the main-window size constraints when the view mode changes', async () => {
    const { invoke } = await import('@tauri-apps/api/core') as { invoke: ReturnType<typeof vi.fn> }

    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })

    invoke.mockClear()

    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('view-toggle-sidebar') })
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('update_current_window_min_size', {
        minWidth: 480,
        minHeight: 400,
        growToFit: true,
      })
    })

    invoke.mockClear()

    await act(async () => { window.__inkTest?.dispatchBrowserMenuCommand?.('view-toggle-sidebar') })
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('update_current_window_min_size', {
        minWidth: 1030,
        minHeight: 400,
        growToFit: true,
      })
    })
  })

  it('does not ask Windows to grow the native window when toggling Properties', async () => {
    const { invoke } = await import('@tauri-apps/api/core') as { invoke: ReturnType<typeof vi.fn> }
    const originalUserAgent = navigator.userAgent
    Object.defineProperty(window.navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    })

    try {
      render(<App />)
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
      })

      invoke.mockClear()

      fireEvent.keyDown(window, { key: 'I', metaKey: true, shiftKey: true })
      await waitFor(() => {
        expect(invoke).toHaveBeenCalledWith('update_current_window_min_size', expect.objectContaining({
          growToFit: false,
        }))
      })
    } finally {
      Object.defineProperty(window.navigator, 'userAgent', {
        configurable: true,
        value: originalUserAgent,
      })
    }
  })
})
