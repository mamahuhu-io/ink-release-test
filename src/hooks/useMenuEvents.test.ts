import { renderHook } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useMenuEvents, dispatchMenuEvent, type MenuEventHandlers } from './useMenuEvents'

const isTauriMock = vi.fn(() => false)
const listenMock = vi.fn()
const invokeMock = vi.fn().mockResolvedValue(undefined)

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => isTauriMock(),
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: (...args: unknown[]) => listenMock(...args),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}))

function makeHandlers(): MenuEventHandlers {
  return {
    onSetViewMode: vi.fn(),
    onCreateDocument: vi.fn(),
    onCreateType: vi.fn(),
    onQuickOpen: vi.fn(),
    onSave: vi.fn(),
    onOpenSettings: vi.fn(),
    onToggleInspector: vi.fn(),
    onCommandPalette: vi.fn(),
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onZoomReset: vi.fn(),
    onToggleOrganized: vi.fn(),
    onArchiveDocument: vi.fn(),
    onDeleteDocument: vi.fn(),
    onSearch: vi.fn(),
    onToggleRawEditor: vi.fn(),
    onToggleDiff: vi.fn(),
    onToggleAIChat: vi.fn(),
    onPastePlainText: vi.fn(),
    onGoBack: vi.fn(),
    onGoForward: vi.fn(),
    onCheckForUpdates: vi.fn(),
    onSelectFilter: vi.fn(),
    onOpenFolder: vi.fn(),
    onRemoveActiveFolder: vi.fn(),
    onRestoreGettingStarted: vi.fn(),
    onAddRemote: vi.fn(),
    onCommitPush: vi.fn(),
    onPull: vi.fn(),
    onResolveConflicts: vi.fn(),
    onViewChanges: vi.fn(),
    onInstallMcp: vi.fn(),
    onReloadFolder: vi.fn(),
    onOpenInNewWindow: vi.fn(),
    onRestoreDeletedDocument: vi.fn(),
    activeTabPathRef: { current: '/vault/test.md' } as React.MutableRefObject<string | null>,
    multiSelectionCommandRef: { current: null },
    activeTabPath: '/vault/test.md',
    hasRestorableDeletedDocument: false,
    hasNoRemote: false,
  }
}

describe('useMenuEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isTauriMock.mockReturnValue(false)
  })

  it('cleans up a native menu listener even if unmounted before listen resolves', async () => {
    isTauriMock.mockReturnValue(true)

    let resolveListen: ((teardown: () => void) => void) | null = null
    const teardown = vi.fn()

    listenMock.mockImplementationOnce(() => new Promise((resolve) => {
      resolveListen = resolve
    }))

    const { unmount } = renderHook(() => useMenuEvents(makeHandlers()))
    await vi.dynamicImportSettled()

    expect(listenMock).toHaveBeenCalledTimes(1)

    unmount()

    resolveListen?.(teardown)
    await vi.dynamicImportSettled()

    expect(teardown).toHaveBeenCalledTimes(1)
  })

  it('swallows stale native menu unlisten failures from dev-mode remounts', async () => {
    isTauriMock.mockReturnValue(true)
    const teardown = vi.fn(() => {
      throw new TypeError("undefined is not an object (evaluating 'listeners[eventId].handlerId')")
    })

    listenMock.mockResolvedValueOnce(teardown)

    const { unmount } = renderHook(() => useMenuEvents(makeHandlers()))
    await vi.dynamicImportSettled()

    expect(() => unmount()).not.toThrow()
    await vi.dynamicImportSettled()
    expect(teardown).toHaveBeenCalledTimes(1)
  })
})

describe('dispatchMenuEvent', () => {
  // View mode events
  it('view-editor-only sets editor-only mode', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-editor-only', h)
    expect(h.onSetViewMode).toHaveBeenCalledWith('editor-only')
  })

  it('view-editor-list sets editor-list mode', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-editor-list', h)
    expect(h.onSetViewMode).toHaveBeenCalledWith('editor-list')
  })

  it('view-all sets all mode', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-all', h)
    expect(h.onSetViewMode).toHaveBeenCalledWith('all')
  })

  // Simple handler events
  it('file-new-note triggers create note', () => {
    const h = makeHandlers()
    dispatchMenuEvent("file-new-document", h)
    expect(h.onCreateDocument).toHaveBeenCalled()
  })

  it('file-daily-note is ignored once the command is removed', () => {
    const h = makeHandlers()
    dispatchMenuEvent('file-daily-note', h)
    expect(h.onCreateDocument).not.toHaveBeenCalled()
    expect(h.onQuickOpen).not.toHaveBeenCalled()
  })

  it('file-quick-open triggers quick open', () => {
    const h = makeHandlers()
    dispatchMenuEvent('file-quick-open', h)
    expect(h.onQuickOpen).toHaveBeenCalled()
  })

  it('file-save triggers save', () => {
    const h = makeHandlers()
    dispatchMenuEvent('file-save', h)
    expect(h.onSave).toHaveBeenCalled()
  })

  it('app-settings triggers open settings', () => {
    const h = makeHandlers()
    dispatchMenuEvent('app-settings', h)
    expect(h.onOpenSettings).toHaveBeenCalled()
  })

  it('view-toggle-document-history triggers toggle inspector', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-toggle-document-history', h)
    expect(h.onToggleInspector).toHaveBeenCalled()
  })

  it('view-command-palette triggers command palette', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-command-palette', h)
    expect(h.onCommandPalette).toHaveBeenCalled()
  })

  it('git-add-remote triggers the add-remote flow', () => {
    const h = makeHandlers()
    dispatchMenuEvent('git-add-remote', h)
    expect(h.onAddRemote).toHaveBeenCalled()
  })

  it('view-zoom-in triggers zoom in', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-zoom-in', h)
    expect(h.onZoomIn).toHaveBeenCalled()
  })

  it('view-zoom-out triggers zoom out', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-zoom-out', h)
    expect(h.onZoomOut).toHaveBeenCalled()
  })

  it('view-zoom-reset triggers zoom reset', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-zoom-reset', h)
    expect(h.onZoomReset).toHaveBeenCalled()
  })

  it('edit-find-in-folder triggers search', () => {
    const h = makeHandlers()
    dispatchMenuEvent('edit-find-in-folder', h)
    expect(h.onSearch).toHaveBeenCalled()
  })

  // Active tab-dependent events
  it("note-archive is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent("document-archive", h)
    expect(h.onArchiveDocument).not.toHaveBeenCalled()
  })

  it('note-archive does nothing when no active tab', () => {
    const h = makeHandlers()
    h.activeTabPathRef = { current: null }
    dispatchMenuEvent("document-archive", h)
    expect(h.onArchiveDocument).not.toHaveBeenCalled()
  })

  it("note-toggle-organized is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent("document-toggle-organized", h)
    expect(h.onToggleOrganized).not.toHaveBeenCalled()
  })

  it("note-toggle-organized is ignored by the document command policy", () => {
    const h = makeHandlers()
    const organizeSelected = vi.fn()
    h.multiSelectionCommandRef.current = {
      selectedPaths: ['/vault/a.md', '/vault/b.md'],
      organizeSelected,
    }

    dispatchMenuEvent("document-toggle-organized", h)

    expect(organizeSelected).not.toHaveBeenCalled()
    expect(h.onToggleOrganized).not.toHaveBeenCalled()
  })

  it('note-toggle-organized does nothing when no active tab', () => {
    const h = makeHandlers()
    h.activeTabPathRef = { current: null }
    dispatchMenuEvent("document-toggle-organized", h)
    expect(h.onToggleOrganized).not.toHaveBeenCalled()
  })

  it('note-delete triggers delete on active tab', () => {
    const h = makeHandlers()
    dispatchMenuEvent("document-delete", h)
    expect(h.onDeleteDocument).toHaveBeenCalledWith('/vault/test.md')
  })

  it('note-delete uses the current multi-selection when available', () => {
    const h = makeHandlers()
    const deleteSelected = vi.fn()
    h.multiSelectionCommandRef.current = {
      selectedPaths: ['/vault/a.md', '/vault/b.md'],
      deleteSelected,
    }

    dispatchMenuEvent("document-delete", h)

    expect(deleteSelected).toHaveBeenCalledTimes(1)
    expect(h.onDeleteDocument).not.toHaveBeenCalled()
  })

  it('note-delete does nothing when no active tab', () => {
    const h = makeHandlers()
    h.activeTabPathRef = { current: null }
    dispatchMenuEvent("document-delete", h)
    expect(h.onDeleteDocument).not.toHaveBeenCalled()
  })

  // Optional handler events
  it('view-go-back triggers go back', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-go-back', h)
    expect(h.onGoBack).toHaveBeenCalled()
  })

  it('view-go-forward triggers go forward', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-go-forward', h)
    expect(h.onGoForward).toHaveBeenCalled()
  })

  it("app-check-for-updates is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('app-check-for-updates', h)
    expect(h.onCheckForUpdates).not.toHaveBeenCalled()
  })

  // New File menu items
  it("file-new-type is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('file-new-type', h)
    expect(h.onCreateType).not.toHaveBeenCalled()
  })

  // New Edit menu items
  it('edit-toggle-raw-editor triggers toggle raw editor', () => {
    const h = makeHandlers()
    dispatchMenuEvent('edit-toggle-raw-editor', h)
    expect(h.onToggleRawEditor).toHaveBeenCalled()
  })

  it('edit-toggle-diff triggers toggle diff', () => {
    const h = makeHandlers()
    dispatchMenuEvent('edit-toggle-diff', h)
    expect(h.onToggleDiff).toHaveBeenCalled()
  })

  it('edit-paste-plain-text triggers plain-text paste', () => {
    const h = makeHandlers()
    dispatchMenuEvent('edit-paste-plain-text', h)
    expect(h.onPastePlainText).toHaveBeenCalled()
  })

  it('view-toggle-ai-chat triggers toggle AI chat', () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-toggle-ai-chat', h)
    expect(h.onToggleAIChat).toHaveBeenCalled()
  })

  it('note-restore-deleted triggers restore deleted note', () => {
    const h = makeHandlers()
    dispatchMenuEvent("document-restore-deleted", h)
    expect(h.onRestoreDeletedDocument).toHaveBeenCalled()
  })

  it("view-toggle-backlinks is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('view-toggle-backlinks', h)
    expect(h.onToggleInspector).not.toHaveBeenCalled()
  })

  // Go menu events
  it('go-all-notes selects all filter', () => {
    const h = makeHandlers()
    dispatchMenuEvent("go-all-documents", h)
    expect(h.onSelectFilter).toHaveBeenCalledWith('all')
  })

  it("go-archived is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('go-archived', h)
    expect(h.onSelectFilter).not.toHaveBeenCalled()
  })

  it('go-changes selects changes filter', () => {
    const h = makeHandlers()
    dispatchMenuEvent('go-changes', h)
    expect(h.onSelectFilter).toHaveBeenCalledWith('changes')
  })

  it("go-inbox is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('go-inbox', h)
    expect(h.onSelectFilter).not.toHaveBeenCalled()
  })

  // Vault menu events
  it('folder-open triggers open document root', () => {
    const h = makeHandlers()
    dispatchMenuEvent('folder-open', h)
    expect(h.onOpenFolder).toHaveBeenCalled()
  })

  it('folder-remove triggers remove active document root', () => {
    const h = makeHandlers()
    dispatchMenuEvent('folder-remove', h)
    expect(h.onRemoveActiveFolder).toHaveBeenCalled()
  })

  it("vault-restore-getting-started is ignored by the document command policy", () => {
    const h = makeHandlers()
    dispatchMenuEvent('vault-restore-getting-started', h)
    expect(h.onRestoreGettingStarted).not.toHaveBeenCalled()
  })

  it('git-commit-push triggers commit push', () => {
    const h = makeHandlers()
    dispatchMenuEvent('git-commit-push', h)
    expect(h.onCommitPush).toHaveBeenCalled()
  })

  it('git-pull triggers pull', () => {
    const h = makeHandlers()
    dispatchMenuEvent('git-pull', h)
    expect(h.onPull).toHaveBeenCalled()
  })

  it('git-resolve-conflicts triggers resolve conflicts', () => {
    const h = makeHandlers()
    dispatchMenuEvent('git-resolve-conflicts', h)
    expect(h.onResolveConflicts).toHaveBeenCalled()
  })

  it('git-view-changes triggers view changes', () => {
    const h = makeHandlers()
    dispatchMenuEvent('git-view-changes', h)
    expect(h.onViewChanges).toHaveBeenCalled()
  })

  it('ai-install-mcp triggers install MCP', () => {
    const h = makeHandlers()
    dispatchMenuEvent('ai-install-mcp', h)
    expect(h.onInstallMcp).toHaveBeenCalled()
  })

  it('folder-reload triggers reload document root', () => {
    const h = makeHandlers()
    dispatchMenuEvent('folder-reload', h)
    expect(h.onReloadFolder).toHaveBeenCalled()
  })

  // Note: open in new window
  it('note-open-in-new-window triggers open in new window', () => {
    const h = makeHandlers()
    dispatchMenuEvent("document-open-in-new-window", h)
    expect(h.onOpenInNewWindow).toHaveBeenCalled()
  })

  // Edge cases
  it('unknown event ID does nothing', () => {
    const h = makeHandlers()
    dispatchMenuEvent('unknown-event', h)
    expect(h.onSetViewMode).not.toHaveBeenCalled()
    expect(h.onCreateDocument).not.toHaveBeenCalled()
    expect(h.onSave).not.toHaveBeenCalled()
  })
})
