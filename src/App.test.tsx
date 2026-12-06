import './App.testSupport'
import './components/Editor'
// Load the real lazy dialog before timing the menu-routing behavior.
import './components/McpSetupDialog'
// Keep cold module transformation outside the agent-routing interaction deadline.
import './components/AppAiWorkspaceSurface'
import { act, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { formatShortcutDisplay } from './hooks/appCommandCatalog'

import { useUpdater } from './hooks/useUpdater'

import { streamAiAgent } from './utils/streamAiAgent'
import App from './App'
import type { Settings } from './types'
import { registerAppTestSetup, render, createSettings, createMockUpdaterResult, mockCommandResults, mockEntries, mockAllContent, type mockDocumentLocations, expectedDefaultDocumentRootPath, AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME, CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME, SLOW_APP_READY_TIMEOUT_MS } from './App.testSupport'

registerAppTestSetup()

describe('App', () => {
  it('renders the document layout', async () => {
    render(<App />)
    expect(await screen.findByRole('button', { name: 'test.md' }, { timeout: 5000 })).toBeInTheDocument()
  })

  it('does not expose knowledge views or create metadata while browsing files', async () => {
    const saveView = vi.fn()
    mockCommandResults.save_view_cmd = saveView
    render(<App />)
    await screen.findByRole('button', { name: 'test.md' })
    expect(screen.queryByRole('button', { name: 'Create view' })).not.toBeInTheDocument()
    expect(saveView).not.toHaveBeenCalled()
  })

  it('loads and displays document root entries in sidebar', async () => {
    render(<App />)
    await waitFor(() => {
      // Entries appear in both Sidebar and NoteList
      expect(screen.getAllByText('test.md').length).toBeGreaterThan(0)
      expect(screen.getAllByText('dev.md').length).toBeGreaterThan(0)
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
  })

  it('keeps folder controls usable and preserves a typed filter during the initial scan', async () => {
    let resolveDocumentFileList: ((value: typeof mockEntries) => void) | null = null
    const documentFileListPromise = new Promise<typeof mockEntries>((resolve) => {
      resolveDocumentFileList = resolve
    })
    mockCommandResults.list_document_files = () => documentFileListPromise

    render(<App />)

    const search = await screen.findByRole('textbox', { name: 'Search files' }, { timeout: 5000 })
    expect(screen.queryByTestId('startup-shell-fallback')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'New document' }).every(button => !button.hasAttribute('disabled'))).toBe(true)
    fireEvent.change(search, { target: { value: 'test.md' } })
    expect(search).toHaveValue('test.md')

    await act(async () => {
      resolveDocumentFileList?.(mockEntries)
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(screen.queryByTestId('startup-shell-fallback')).not.toBeInTheDocument()
      expect(screen.queryByTestId("document-list-loading-skeleton")).not.toBeInTheDocument()
      expect(screen.getAllByText('test.md').length).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: 'dev.md' })).not.toBeInTheDocument()
      expect(search).toHaveValue('test.md')
    })
  })

  it('shows empty state in editor when no note is selected', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('Open or create a Markdown document')).toBeInTheDocument()
    })
  })

  it('opens an editable document window without indexing its parent directory', async () => {
    const listDocumentFiles = vi.fn(() => mockEntries)
    const readFileEntry = vi.fn(({ path }: { path: string }) =>
      mockEntries.find((entry) => entry.path === path) ?? null,
    )
    const getDocumentContent = vi.fn(({ path }: { path: string }) => new Map(Object.entries(mockAllContent)).get(path) ?? '')
    mockCommandResults.list_document_files = listDocumentFiles
    mockCommandResults.read_file_entry = readFileEntry
    mockCommandResults.read_document_source = getDocumentContent
    window.history.replaceState(
      {},
      '',
      "/?window=document&path=%2Fvault%2Ftest.md&documentRootPath=%2Fvault&title=Test+Project",
    )

    render(<App />)

    await waitFor(() => expect(readFileEntry).toHaveBeenCalled())
    expect(readFileEntry).toHaveBeenCalledWith({ path: '/vault/test.md', documentRootPath: '/vault' })
    await waitFor(() => expect(getDocumentContent).toHaveBeenCalled())
    expect(getDocumentContent).toHaveBeenCalledWith({ path: '/vault/test.md', documentRootPath: '/vault' })
    await waitFor(() => expect(window.__inkTest?.activeTabPath).toBe('/vault/test.md'))
    expect(await screen.findByTestId('blocknote-view', {}, { timeout: SLOW_APP_READY_TIMEOUT_MS })).toHaveAttribute('data-editable', 'true')
    expect(listDocumentFiles).not.toHaveBeenCalled()
  }, SLOW_APP_READY_TIMEOUT_MS * 2)

  it('shows keyboard shortcut hints', async () => {
    const quickOpenHint = formatShortcutDisplay({ display: '⌘P' })
    const newDocumentHint = formatShortcutDisplay({ display: '⌘N' })
    const { container } = render(<App />)
    await screen.findByText('Open or create a Markdown document')

    await waitFor(() => {
      const visibleText = container.textContent ?? ''
      expect(visibleText).toContain(`${quickOpenHint} to search`)
      expect(visibleText).toContain(`${newDocumentHint} to create`)
    })
  })

  it('registers keyboard shortcuts without error', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    })

    // Cmd+S with no pending changes shows "Nothing to save"
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    await waitFor(() => {
      expect(screen.getByText('Nothing to save')).toBeInTheDocument()
    })
  })

  it('creates a Cmd+N draft without writing a Markdown file', async () => {
    const saveDocumentContent = vi.fn()
    mockCommandResults.save_document_source = saveDocumentContent
    render(<App />)
    await screen.findByRole('button', { name: 'test.md' })
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN', metaKey: true })
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Untitled document' })).toHaveAttribute('aria-selected', 'true')
    })
    expect(saveDocumentContent).not.toHaveBeenCalled()
    expect(window.__inkTest?.activeTabPath).toBeNull()
  })

  it('blocks upstream updates from the status bar and native menu in the document edition', async () => {
    const check = vi.fn(async () => ({ kind: 'up-to-date' as const }))
    vi.mocked(useUpdater).mockReturnValue(createMockUpdaterResult(check))
    render(<App />)
    await screen.findByRole('button', { name: 'test.md' })
    fireEvent.click(screen.getByTestId('status-build-number'))
    act(() => { window.__inkTest?.dispatchBrowserMenuCommand?.('app-check-for-updates') })
    expect(check).not.toHaveBeenCalled()
    expect(vi.mocked(useUpdater).mock.calls.at(-1)?.[1]).toBe(false)
  })

  it('shows the external AI setup dialog from the menu when AI onboarding is active', async () => {
    localStorage.removeItem(AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME)
    localStorage.removeItem(CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME)
    mockCommandResults.get_ai_agents_status = {
      claude_code: { installed: true, version: '2.1.90' },
      codex: { installed: true, version: '0.122.0-alpha.1' },
      opencode: { installed: false, version: null },
      pi: { installed: false, version: null },
      antigravity: { installed: false, version: null },
    }
    mockCommandResults.check_mcp_status = 'installed'

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('AI is ready')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })

    await waitFor(() => {
      expect(typeof window.__inkTest?.dispatchBrowserMenuCommand).toBe('function')
    })

    act(() => {
      window.__inkTest?.dispatchBrowserMenuCommand?.('ai-install-mcp')
    })

    await waitFor(() => {
      expect(screen.getByText('Manage External AI Tools')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    expect(screen.getByTestId('mcp-setup-dialog')).toBeInTheDocument()
    expect(screen.queryByText('AI is ready')).not.toBeInTheDocument()
  })

  it('routes right-panel AI chat messages to the selected default agent', async () => {
    mockCommandResults.get_settings = createSettings({
      default_ai_target: 'agent:codex',
    })
    mockCommandResults.get_ai_agents_status = {
      claude_code: { installed: true, version: '2.1.90' },
      codex: { installed: true, version: '0.122.0-alpha.1' },
      opencode: { installed: false, version: null },
      pi: { installed: false, version: null },
      antigravity: { installed: false, version: null },
    }

    render(<App />)

    await screen.findByRole('button', { name: 'test.md' })
    fireEvent.keyDown(window, { key: 'l', code: 'KeyL', metaKey: true, shiftKey: true })

    const input = await screen.findByTestId('agent-input', {}, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    await waitFor(() => {
      expect(input).toHaveAttribute('aria-placeholder', 'Ask Codex')
    })

    input.textContent = 'Summarize the active vault'
    fireEvent.input(input)
    fireEvent.click(screen.getByTestId('agent-send'))

    await waitFor(() => {
      expect(streamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
        agent: 'codex',
      }))
    })
  })

  it('waits for saved AI agent settings before sending right-panel messages', async () => {
    let resolveSettings: ((settings: Settings) => void) | null = null
    mockCommandResults.get_settings = () => new Promise((resolve) => {
      resolveSettings = resolve
    })
    mockCommandResults.get_ai_agents_status = {
      claude_code: { installed: true, version: '2.1.90' },
      codex: { installed: true, version: '0.122.0-alpha.1' },
      opencode: { installed: false, version: null },
      pi: { installed: false, version: null },
      antigravity: { installed: false, version: null },
    }

    render(<App />)

    await screen.findByRole('button', { name: 'test.md' })
    fireEvent.keyDown(window, { key: 'l', code: 'KeyL', metaKey: true, shiftKey: true })

    const input = await screen.findByTestId('agent-input', {}, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    fireEvent.click(screen.getByTestId('agent-send'))

    await act(async () => {
      await Promise.resolve()
    })
    expect(streamAiAgent).not.toHaveBeenCalled()

    await act(async () => {
      resolveSettings?.(createSettings({
        default_ai_target: 'agent:codex',
      }))
    })

    await waitFor(() => {
      expect(input).toHaveAttribute('aria-placeholder', 'Ask Codex')
    })

    input.textContent = 'Summarize the active vault'
    fireEvent.input(input)
    fireEvent.click(screen.getByTestId('agent-send'))

    await waitFor(() => {
      expect(streamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
        agent: 'codex',
      }))
    })
  })

  it('shows onboarding after telemetry consent when no active document root is configured', async () => {
    mockCommandResults.get_settings = createSettings({ telemetry_consent: null })
    mockCommandResults.load_document_locations = { recent_folders: [], selected_root: null }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === expectedDefaultDocumentRootPath

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Help improve Ink')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })

    fireEvent.click(screen.getByTestId('telemetry-accept'))

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    expect(screen.getByTestId('welcome-open-folder')).toHaveTextContent('Open folder')
  })

  it.each([
    ['telemetry-accept', 'Allow anonymous reporting'],
    ['telemetry-decline', 'No thanks'],
  ])('restores an explicitly selected root after %s', async (buttonTestId) => {
    const rememberedDefaultDocumentRootPath = expectedDefaultDocumentRootPath
    localStorage.setItem('ink:welcome-dismissed', '1')
    mockCommandResults.get_settings = createSettings({ telemetry_consent: null })
    mockCommandResults.load_document_locations = {
      recent_folders: [],
      selected_root: rememberedDefaultDocumentRootPath,

    }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === rememberedDefaultDocumentRootPath

    mockCommandResults.list_document_files = mockEntries.map(entry => ({ ...entry, path: `${rememberedDefaultDocumentRootPath}/${entry.filename}` }))

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Help improve Ink')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })

    fireEvent.click(screen.getByTestId(buttonTestId))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'test.md' })).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    expect(screen.queryByTestId('welcome-screen')).not.toBeInTheDocument()
  })

  it('keeps one startup shell visible while the last document root is still resolving', async () => {
    localStorage.setItem('ink:welcome-dismissed', '1')

    let resolveDocumentLocations: ((value: typeof mockDocumentLocations) => void) | null = null

    mockCommandResults.load_document_locations = () =>
      new Promise<typeof mockDocumentLocations>((resolve) => {
        resolveDocumentLocations = resolve
      })
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === '/work'

    render(<App />)

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByTestId('startup-shell-fallback')).toBeInTheDocument()
    expect(screen.queryByTestId("document-list-loading-skeleton")).not.toBeInTheDocument()
    expect(screen.queryByTestId('status-folder-reloading')).not.toBeInTheDocument()

    await act(async () => {
      resolveDocumentLocations?.({
        recent_folders: [{ label: 'Work Vault', path: '/work' }],
        selected_root: '/work',

      })
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(screen.queryByTestId('startup-shell-fallback')).not.toBeInTheDocument()
      expect(screen.getByTestId('status-folder-trigger')).toHaveTextContent('Work Vault')
    })
  })

  it('shows the missing-document-root screen once the resolved active document root is confirmed missing', async () => {
    localStorage.setItem('ink:welcome-dismissed', '1')
    mockCommandResults.load_document_locations = {
      recent_folders: [{ label: 'Old Vault', path: '/missing-vault' }],
      selected_root: '/missing-vault',

    }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === expectedDefaultDocumentRootPath

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('/missing-vault')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    expect(screen.getByTestId('welcome-open-folder')).toHaveTextContent('Open folder')
  })

  it('shows welcome instead of folder-missing when the missing path was not a persisted active document root', async () => {
    localStorage.setItem('ink:welcome-dismissed', '1')
    mockCommandResults.load_document_locations = {
      recent_folders: [],
      selected_root: null,

    }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === expectedDefaultDocumentRootPath

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Welcome to Ink')).toBeInTheDocument()
    })
    expect(screen.getByTestId('welcome-open-folder')).toHaveTextContent('Open folder')
  })

  it('persists an existing document root and shows AI onboarding after first-run open', async () => {
    const selectedDocumentRootPath = '/Users/mock/Documents/Work Vault'
    const saveDocumentLocations = vi.fn()
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('file:///Users/mock/Documents/Work%20Vault')

    localStorage.removeItem(CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME)
    mockCommandResults.load_document_locations = { recent_folders: [], selected_root: null }
    mockCommandResults.check_document_root_exists = (args?: { path?: string }) => args?.path === selectedDocumentRootPath
    mockCommandResults.get_ai_agents_status = {}
    mockCommandResults.save_document_locations = (args?: {
      locations?: { recent_folders?: Array<{ label: string; path: string }>; selected_root?: string | null }
    }) => {
      saveDocumentLocations(args)
      return structuredClone(args?.locations)
    }

    render(<App />)

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })

    fireEvent.click(screen.getByTestId('welcome-open-folder'))

    await waitFor(() => {
      expect(saveDocumentLocations).toHaveBeenCalledWith({
        expectedFolders: [],
        updateSelection: true,
        locations: {
          recent_folders: [{
            label: 'Work Vault',
            path: selectedDocumentRootPath,




          }],
          selected_root: selectedDocumentRootPath,


        },
      })
    })
    expect(saveDocumentLocations).toHaveBeenCalledTimes(1)

    await waitFor(() => {
      expect(screen.getByTestId('ai-agents-onboarding-screen')).toBeInTheDocument()
    }, { timeout: SLOW_APP_READY_TIMEOUT_MS })
    expect(screen.getByText('AI setup is optional')).toBeInTheDocument()

    promptSpy.mockRestore()
  })

  it('does not offer a knowledge template during first-run onboarding', async () => {
    mockCommandResults.load_document_locations = { recent_folders: [], selected_root: null }
    mockCommandResults.check_document_root_exists = false
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Open folder' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create folder' })).toBeInTheDocument()
    expect(screen.queryByTestId('welcome-create-vault')).not.toBeInTheDocument()
  })

})
