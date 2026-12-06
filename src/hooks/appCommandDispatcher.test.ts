import { isDocumentCommand } from './documentCommandPolicy'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  APP_COMMAND_IDS,
  dispatchAppCommand,
  executeAppCommand,
  findShortcutCommandId,
  findShortcutCommandIdForEvent,
  isAppCommandId,
  isNativeMenuCommandId,
  recordSuppressedShortcutCommand,
  resetAppCommandDispatchStateForTests,
  type AppCommandHandlers,
} from './appCommandDispatcher'
import {
  APP_COMMAND_DEFINITIONS,
  getDeterministicShortcutQaDefinition,
  APP_COMMAND_MENU_SECTIONS,
  APP_COMMAND_MENU_STATE_GROUPS,
  getShortcutEventInit,
} from './appCommandCatalog'

const originalUserAgent = navigator.userAgent

function setUserAgent(userAgent: string) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    value: userAgent,
  })
}

function makeHandlers(): AppCommandHandlers {
  return {
    onEditorMenuCommand: vi.fn(),
    onSetViewMode: vi.fn(),
    onCreateDocument: vi.fn(),
    onCreateType: vi.fn(),
    onQuickOpen: vi.fn(),
    onSave: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onOpenSettings: vi.fn(),
    onToggleInspector: vi.fn(),
    onCommandPalette: vi.fn(),
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onZoomReset: vi.fn(),
    onToggleOrganized: vi.fn(),
    onToggleFavorite: vi.fn(),
    onArchiveDocument: vi.fn(),
    onDeleteDocument: vi.fn(),
    onSearch: vi.fn(),
    onToggleRawEditor: vi.fn(),
    onToggleDiff: vi.fn(),
    onToggleAIChat: vi.fn(),
    onToggleTableOfContents: vi.fn(),
    onPastePlainText: vi.fn(),
    onGoBack: vi.fn(),
    onGoForward: vi.fn(),
    onCheckForUpdates: vi.fn(),
    onSelectFilter: vi.fn(),
    onOpenFolder: vi.fn(),
    onRemoveActiveFolder: vi.fn(),
    onRestoreGettingStarted: vi.fn(),
    onCommitPush: vi.fn(),
    onPull: vi.fn(),
    onResolveConflicts: vi.fn(),
    onViewChanges: vi.fn(),
    onInstallMcp: vi.fn(),
    onOpenInNewWindow: vi.fn(),
    onReloadFolder: vi.fn(),
    onRestoreDeletedDocument: vi.fn(),
    activeTabPathRef: { current: '/vault/test.md' },
    multiSelectionCommandRef: { current: null },
  }
}

function expectShortcutEventCommand(
  event: Partial<KeyboardEvent> & Pick<KeyboardEvent, 'key' | 'code'>,
  commandId: string | null,
) {
  expect(
    findShortcutCommandIdForEvent({
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...event,
    }),
  ).toBe(commandId)
}

describe('folder, Git and AI command contract', () => {
  it.each([
    'vault-open', 'vault-remove', 'vault-reload', 'edit-find-in-vault',
    'vault-add-remote', 'vault-commit-push', 'vault-pull', 'vault-resolve-conflicts',
    'vault-view-changes', 'vault-install-mcp',
  ])('rejects the replaced command ID %s', id => {
    expect(isAppCommandId(id)).toBe(false)
    expect(isNativeMenuCommandId(id)).toBe(false)
  })
})

describe('retired knowledge command definitions', () => {
  it.each([
    'app-check-for-updates', 'file-new-type', 'view-toggle-backlinks',
    'go-archived', 'go-inbox', "document-toggle-organized", "document-toggle-favorite",
    "document-archive", 'vault-restore-getting-started',
  ])('does not register retired command %s', id => {
    expect(isAppCommandId(id)).toBe(false)
    expect(isNativeMenuCommandId(id)).toBe(false)
  })
})

describe('appCommandDispatcher', () => {
  afterEach(() => {
    setUserAgent(originalUserAgent)
    resetAppCommandDispatchStateForTests()
  })

  it('recognizes valid command ids', () => {
    expect(isAppCommandId(APP_COMMAND_IDS.fileNewDocument)).toBe(true)
    expect(isAppCommandId('not-a-command')).toBe(false)
  })

  it('routes the native close command to the document save boundary', () => {
    const onCloseTab = vi.fn()
    const handlers = { ...makeHandlers(), onCloseTab }
    expect(executeAppCommand(APP_COMMAND_IDS.fileCloseTab, handlers, 'native-menu')).toBe(true)
    expect(onCloseTab).toHaveBeenCalledOnce()
  })

  it('rejects knowledge mutations in the document application', () => {
    const handlers = makeHandlers()
    expect(executeAppCommand('file-new-type', handlers, 'native-menu')).toBe(false)
    expect(handlers.onCreateType).not.toHaveBeenCalled()
  })

  it('no longer recognizes the removed daily-note menu id', () => {
    expect(isAppCommandId('file-daily-note')).toBe(false)
  })

  it('distinguishes native menu ids from keyboard-only ids', () => {
    expect(isNativeMenuCommandId(APP_COMMAND_IDS.fileNewDocument)).toBe(true)
    expect(isNativeMenuCommandId("document-toggle-favorite")).toBe(false)
  })

  it('derives native menu command IDs from the shared command menu manifest', () => {
    const menuCommandIds = APP_COMMAND_MENU_SECTIONS.flatMap(section =>
      section.items.flatMap(item => item.kind === 'command' ? [item.commandId] : []),
    )

    expect(menuCommandIds).toContain(APP_COMMAND_IDS.fileNewDocument)
    expect(menuCommandIds).toContain(APP_COMMAND_IDS.editPastePlainText)
    expect(menuCommandIds).toContain(APP_COMMAND_IDS.viewGoBack)
    expect(menuCommandIds).not.toContain("document-toggle-favorite")
  })

  it('keeps native menu state groups inside the shared command menu manifest', () => {
    const menuCommandIds = new Set(
      APP_COMMAND_MENU_SECTIONS.flatMap(section =>
        section.items.flatMap(item => item.kind === 'command' ? [item.menuItemId] : []),
      ),
    )

    for (const commandIds of Object.values(APP_COMMAND_MENU_STATE_GROUPS)) {
      for (const commandId of commandIds) {
        expect(menuCommandIds.has(commandId)).toBe(true)
      }
    }
  })

  it('finds raw editor, AI, and plain-text paste shortcuts from the shared catalog', () => {
    expect(findShortcutCommandId('command-or-ctrl', 'o', 'KeyO')).toBe(APP_COMMAND_IDS.fileOpenDocument)
    expect(findShortcutCommandId('command-or-ctrl', 'z', 'KeyZ')).toBe(APP_COMMAND_IDS.editUndo)
    expect(findShortcutCommandId('command-or-ctrl-shift', 'z', 'KeyZ')).toBe(APP_COMMAND_IDS.editRedo)
    expect(findShortcutCommandId('command-or-ctrl', '\\')).toBe(APP_COMMAND_IDS.editToggleRawEditor)
    expect(findShortcutCommandId('command-or-ctrl', '§', 'Backslash')).toBe(APP_COMMAND_IDS.editToggleRawEditor)
    expect(findShortcutCommandId('command-or-ctrl-shift', '¬', 'KeyL')).toBe(APP_COMMAND_IDS.viewToggleAiChat)
    expect(findShortcutCommandId('command-or-ctrl-shift', 'T', 'KeyT')).toBe(APP_COMMAND_IDS.viewToggleTableOfContents)
    expect(findShortcutCommandId('command-or-ctrl-shift', 'v', 'KeyV')).toBe(APP_COMMAND_IDS.editPastePlainText)
  })

  it('routes every active shortcut-capable command through the dispatcher', () => {
    const descriptor = Object.getOwnPropertyDescriptor(document, 'execCommand')
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn().mockReturnValue(true) })
    for (const [commandId, definition] of Object.entries(APP_COMMAND_DEFINITIONS)) {
      if (!definition.shortcut || !isDocumentCommand(commandId)) continue

      const handlers = makeHandlers()
      const handled = dispatchAppCommand(commandId, handlers)
      expect(handled, `shortcut command ${commandId} should dispatch through a handler`).toBe(true)
    }
    if (descriptor) Object.defineProperty(document, 'execCommand', descriptor)
    else Reflect.deleteProperty(document, 'execCommand')
  })

  it('gives every shortcut command an explicit deterministic QA strategy', () => {
    expect(getDeterministicShortcutQaDefinition(APP_COMMAND_IDS.fileNewDocument)).toMatchObject({
      preferredMode: 'native-menu-command',
      supportsRendererShortcutEvent: true,
      supportsNativeMenuCommand: true,
      requiresManualNativeAcceleratorQa: true,
    })
    expect(getDeterministicShortcutQaDefinition(APP_COMMAND_IDS.viewToggleDocumentHistory)).toMatchObject({
      preferredMode: 'renderer-shortcut-event',
      supportsRendererShortcutEvent: true,
      supportsNativeMenuCommand: true,
      requiresManualNativeAcceleratorQa: false,
    })
    expect(getDeterministicShortcutQaDefinition(APP_COMMAND_IDS.viewAll)).toBeNull()
    expect(getDeterministicShortcutQaDefinition(APP_COMMAND_IDS.editPastePlainText)).toMatchObject({
      preferredMode: 'native-menu-command',
      supportsRendererShortcutEvent: true,
      supportsNativeMenuCommand: true,
      requiresManualNativeAcceleratorQa: true,
    })
  })

  it('builds deterministic keyboard events from the shared shortcut manifest', () => {
    expect(getShortcutEventInit(APP_COMMAND_IDS.viewToggleAiChat)).toMatchObject({
      key: 'l',
      code: 'KeyL',
      metaKey: true,
      ctrlKey: false,
      shiftKey: true,
    })
    expect(getShortcutEventInit(APP_COMMAND_IDS.viewToggleAiChat, { preferControl: true })).toMatchObject({
      key: 'l',
      code: 'KeyL',
      metaKey: false,
      ctrlKey: true,
      shiftKey: true,
    })
    expect(getShortcutEventInit(APP_COMMAND_IDS.viewGoBack)).toMatchObject({
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
    })
    expect(getShortcutEventInit(APP_COMMAND_IDS.editReplaceInDocument)).toBeNull()
  })

  it('resolves event modifiers through the shared shortcut catalog', () => {
    expectShortcutEventCommand({ key: 'o', code: 'KeyO', metaKey: true }, APP_COMMAND_IDS.fileOpenDocument)
    expectShortcutEventCommand({ key: '§', code: 'Backslash', metaKey: true }, APP_COMMAND_IDS.editToggleRawEditor)
    expectShortcutEventCommand({ key: '¬', code: 'KeyL', metaKey: true, shiftKey: true }, APP_COMMAND_IDS.viewToggleAiChat)
    expectShortcutEventCommand({ key: 'I', code: 'KeyI', metaKey: true, shiftKey: true }, APP_COMMAND_IDS.viewToggleDocumentHistory)
    expectShortcutEventCommand({ key: 'ArrowLeft', code: 'ArrowLeft', metaKey: true }, APP_COMMAND_IDS.viewGoBack)
    expectShortcutEventCommand({ key: 'ArrowRight', code: 'ArrowRight', metaKey: true }, APP_COMMAND_IDS.viewGoForward)
    expectShortcutEventCommand({ key: 'l', code: 'KeyL', ctrlKey: true, shiftKey: true }, APP_COMMAND_IDS.viewToggleAiChat)
    expectShortcutEventCommand({ key: 'T', code: 'KeyT', metaKey: true, shiftKey: true }, APP_COMMAND_IDS.viewToggleTableOfContents)
    expectShortcutEventCommand({ key: 'V', code: 'KeyV', metaKey: true, shiftKey: true }, APP_COMMAND_IDS.editPastePlainText)
    expectShortcutEventCommand({ key: 'z', code: 'KeyZ', metaKey: true }, APP_COMMAND_IDS.editUndo)
    expectShortcutEventCommand({ key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true }, APP_COMMAND_IDS.editRedo)
  })

  it('recognizes a backslash produced with Scandinavian macOS modifiers', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')

    expectShortcutEventCommand(
      { key: '\\', code: 'Digit7', metaKey: true, altKey: true, shiftKey: true },
      APP_COMMAND_IDS.editToggleRawEditor,
    )
  })

  it('keeps unrelated Option shortcuts and non-macOS layout chords unassigned', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
    expectShortcutEventCommand({ key: '/', code: 'Digit7', metaKey: true, altKey: true, shiftKey: true }, null)
    expectShortcutEventCommand({ key: '\\', code: 'Digit7', altKey: true, shiftKey: true }, null)

    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
    expectShortcutEventCommand(
      { key: '\\', code: 'Digit7', ctrlKey: true, altKey: true, shiftKey: true },
      null,
    )
  })

  it('prefers the active keyboard layout over physical letter keys', () => {
    expectShortcutEventCommand({ key: 'p', code: 'KeyN', metaKey: true }, APP_COMMAND_IDS.fileQuickOpen)
    expectShortcutEventCommand({ key: 'n', code: 'KeyP', metaKey: true }, APP_COMMAND_IDS.fileNewDocument)
  })

  it('maps Ctrl+Y to redo only off macOS', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
    expectShortcutEventCommand({ key: 'y', code: 'KeyY', ctrlKey: true }, APP_COMMAND_IDS.editRedo)

    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
    expectShortcutEventCommand({ key: 'y', code: 'KeyY', ctrlKey: true }, null)
  })

  it('ignores macOS Control-only shortcuts so native text editing bindings pass through', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')

    expectShortcutEventCommand({ key: 'e', code: 'KeyE', ctrlKey: true }, null)
    expectShortcutEventCommand({ key: 'n', code: 'KeyN', ctrlKey: true }, null)
    expectShortcutEventCommand({ key: 'p', code: 'KeyP', ctrlKey: true }, null)
    expectShortcutEventCommand({ key: 'd', code: 'KeyD', ctrlKey: true }, null)
    expectShortcutEventCommand({ key: 'e', code: 'KeyE', metaKey: true }, null)
  })

  it('dispatches create note through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.fileNewDocument, handlers)).toBe(true)
    expect(handlers.onCreateDocument).toHaveBeenCalled()
  })

  it('dispatches inspector toggle through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.viewToggleDocumentHistory, handlers)).toBe(true)
    expect(handlers.onToggleInspector).toHaveBeenCalled()
  })

  it('dispatches AI panel toggle through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.viewToggleAiChat, handlers)).toBe(true)
    expect(handlers.onToggleAIChat).toHaveBeenCalled()
  })

  it('dispatches table of contents toggle through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.viewToggleTableOfContents, handlers)).toBe(true)
    expect(handlers.onToggleTableOfContents).toHaveBeenCalled()
  })

  it('dispatches plain-text paste through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.editPastePlainText, handlers)).toBe(true)
    expect(handlers.onPastePlainText).toHaveBeenCalled()
  })

  it('dispatches undo and redo through the shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.editUndo, handlers)).toBe(true)
    expect(dispatchAppCommand(APP_COMMAND_IDS.editRedo, handlers)).toBe(true)
    expect(handlers.onUndo).toHaveBeenCalledOnce()
    expect(handlers.onRedo).toHaveBeenCalledOnce()
  })

  it("deletes the active file while rejecting metadata-only note commands", () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand("document-toggle-favorite", handlers)).toBe(false)
    expect(dispatchAppCommand("document-toggle-organized", handlers)).toBe(false)
    expect(dispatchAppCommand(APP_COMMAND_IDS.documentDelete, handlers)).toBe(true)
    expect(handlers.onToggleFavorite).not.toHaveBeenCalled()
    expect(handlers.onToggleOrganized).not.toHaveBeenCalled()
    expect(handlers.onDeleteDocument).toHaveBeenCalledWith('/vault/test.md')
  })

  it("deletes the selected files without invoking metadata organization", () => {
    const handlers = makeHandlers()
    const deleteSelected = vi.fn()
    const organizeSelected = vi.fn()
    handlers.multiSelectionCommandRef.current = {
      selectedPaths: ['/vault/a.md', '/vault/b.md'],
      deleteSelected,
      organizeSelected,
    }

    expect(dispatchAppCommand("document-toggle-organized", handlers)).toBe(false)
    expect(dispatchAppCommand(APP_COMMAND_IDS.documentDelete, handlers)).toBe(true)

    expect(organizeSelected).not.toHaveBeenCalled()
    expect(deleteSelected).toHaveBeenCalledTimes(1)
    expect(handlers.onToggleOrganized).not.toHaveBeenCalled()
    expect(handlers.onDeleteDocument).not.toHaveBeenCalled()
  })

  it('does not fall back to the active note when multi-selection cannot handle the command', () => {
    const handlers = makeHandlers()
    handlers.multiSelectionCommandRef.current = {
      selectedPaths: ['/vault/a.md', '/vault/b.md'],
    }

    expect(dispatchAppCommand("document-toggle-organized", handlers)).toBe(false)
    expect(handlers.onToggleOrganized).not.toHaveBeenCalled()
  })

  it('no-ops note-scoped commands when there is no active note', () => {
    const handlers = makeHandlers()
    handlers.activeTabPathRef.current = null
    expect(dispatchAppCommand("document-toggle-favorite", handlers)).toBe(false)
    expect(dispatchAppCommand("document-toggle-organized", handlers)).toBe(false)
    expect(dispatchAppCommand(APP_COMMAND_IDS.documentDelete, handlers)).toBe(false)
    expect(handlers.onToggleFavorite).not.toHaveBeenCalled()
    expect(handlers.onToggleOrganized).not.toHaveBeenCalled()
    expect(handlers.onDeleteDocument).not.toHaveBeenCalled()
  })

  it('dispatches navigation filters through the same shared command path', () => {
    const handlers = makeHandlers()
    expect(dispatchAppCommand(APP_COMMAND_IDS.goChanges, handlers)).toBe(true)
    expect(handlers.onSelectFilter).toHaveBeenCalledWith('changes')
  })

  it('suppresses a native-menu echo after renderer keyboard dispatch', () => {
    const handlers = makeHandlers()

    expect(executeAppCommand(APP_COMMAND_IDS.viewToggleDocumentHistory, handlers, 'renderer-keyboard')).toBe(true)
    expect(executeAppCommand(APP_COMMAND_IDS.viewToggleDocumentHistory, handlers, 'native-menu')).toBe(false)
    expect(handlers.onToggleInspector).toHaveBeenCalledTimes(1)
  })

  it('suppresses a renderer keyboard echo after native-menu dispatch', () => {
    const handlers = makeHandlers()

    expect(executeAppCommand(APP_COMMAND_IDS.viewToggleAiChat, handlers, 'native-menu')).toBe(true)
    expect(executeAppCommand(APP_COMMAND_IDS.viewToggleAiChat, handlers, 'renderer-keyboard')).toBe(false)
    expect(handlers.onToggleAIChat).toHaveBeenCalledTimes(1)
  })

  it('suppresses a native-menu history echo after renderer keyboard yields to text editing', () => {
    const handlers = makeHandlers()

    recordSuppressedShortcutCommand(APP_COMMAND_IDS.viewGoBack)

    expect(executeAppCommand(APP_COMMAND_IDS.viewGoBack, handlers, 'native-menu')).toBe(false)
    expect(handlers.onGoBack).not.toHaveBeenCalled()
  })
})
