import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { APP_COMMAND_IDS, getAppCommandShortcutDisplay } from '../hooks/appCommandCatalog'
import { makeEntry, mockEntries, renderDocumentList } from '../test-utils/documentListTestUtils'

function requiredShortcut(command: Parameters<typeof getAppCommandShortcutDisplay>[0]): string {
  const shortcut = getAppCommandShortcutDisplay(command)
  if (!shortcut) throw new Error('Expected command shortcut')
  return shortcut
}

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
}

function createContextMenuActions() {
  return {
    onOpenInNewWindow: vi.fn(),
    onBulkDeletePermanently: vi.fn(),
    onExportPdf: vi.fn(),
    onRenameFilename: vi.fn(),
    onRevealFile: vi.fn(),
    onCopyFilePath: vi.fn(),
    canCopyGitUrl: vi.fn(() => true),
    onCopyGitUrl: vi.fn(),
  }
}

function renderDocumentListWithFullActionMenu() {
  renderDocumentList({
    canCopyGitUrl: vi.fn(() => true),
    onBulkDeletePermanently: vi.fn(),
    onCopyFilePath: vi.fn(),
    onCopyGitUrl: vi.fn(),
    onExportPdf: vi.fn(),
    onOpenInNewWindow: vi.fn(),
    onRenameFilename: vi.fn(),
    onRevealFile: vi.fn(),
  })
}

function openBuildLaputaActions() {
  fireEvent.contextMenu(screen.getByText('Build Ink App'))
}

function clickBuildLaputaAction(label: string) {
  openBuildLaputaActions()
  fireEvent.click(screen.getByText(label))
}

describe('DocumentList context menu', () => {
  it('opens note actions from a right-clicked note item', () => {
    const actions = createContextMenuActions()
    renderDocumentList(actions)

    openBuildLaputaActions()

    expect(screen.getByTestId("document-list-context-menu")).toBeInTheDocument()
    expect(screen.getByTestId("document-list-context-menu")).toHaveClass('z-[12000]')
    expect(screen.getByTestId("document-list-context-menu").parentElement).toBe(document.body)
    expect(screen.getByText(requiredShortcut(APP_COMMAND_IDS.documentOpenInNewWindow))).toBeInTheDocument()
    expect(screen.queryByText('⌘D')).not.toBeInTheDocument()
    expect(screen.queryByText('⌘E')).not.toBeInTheDocument()
    expect(screen.getByText(requiredShortcut(APP_COMMAND_IDS.documentDelete))).toBeInTheDocument()

    fireEvent.click(screen.getByText('Open in New Window'))
    expect(actions.onOpenInNewWindow).toHaveBeenCalledWith(mockEntries[0])

    clickBuildLaputaAction('Rename filename')
    expect(screen.getByTestId("document-list-rename-dialog")).toBeInTheDocument()
    expect(screen.getByTestId("document-list-rename-input")).toHaveValue('26q1-ink-app')
    fireEvent.change(screen.getByTestId("document-list-rename-input"), { target: { value: 'renamed-from-menu.md ' } })
    fireEvent.click(screen.getByText('Rename'))
    expect(actions.onRenameFilename).toHaveBeenCalledWith(mockEntries[0].path, 'renamed-from-menu')

    clickBuildLaputaAction('Reveal in Finder')
    expect(actions.onRevealFile).toHaveBeenCalledWith(mockEntries[0].path)

    clickBuildLaputaAction('Copy file path')
    expect(actions.onCopyFilePath).toHaveBeenCalledWith(mockEntries[0].path)

    clickBuildLaputaAction('Copy git URL')
    expect(actions.canCopyGitUrl).toHaveBeenCalledWith(mockEntries[0])
    expect(actions.onCopyGitUrl).toHaveBeenCalledWith(mockEntries[0])

    clickBuildLaputaAction('Export PDF…')
    expect(actions.onExportPdf).toHaveBeenCalledWith(mockEntries[0])

    clickBuildLaputaAction('Delete this document')
    expect(actions.onBulkDeletePermanently).toHaveBeenCalledWith([mockEntries[0].path])
  }, 20_000)

  it('preserves metadata without offering retired state actions', () => {
    renderDocumentList({
      onRevealFile: vi.fn(),
      entries: [
        makeEntry({
          favorite: true,
          organized: true,
          path: '/vault/stateful.md',
          title: 'Stateful Note',
        }),
      ],
    })

    fireEvent.contextMenu(screen.getByText('Stateful Note'))

    expect(screen.getByTestId('document-list-context-menu')).toBeInTheDocument()
    expect(screen.queryByText('Remove from Favorites')).not.toBeInTheDocument()
    expect(screen.queryByText('Mark as Unorganized')).not.toBeInTheDocument()
    expect(screen.queryByText('Archive this note')).not.toBeInTheDocument()
    expect(screen.queryByText("Open note's neighborhood")).not.toBeInTheDocument()
  })

  it('hides the organized action for PDF file rows while keeping file actions', () => {
    const pdfEntry = makeEntry({
      fileKind: 'binary',
      filename: 'research.pdf',
      path: '/vault/research.pdf',
      title: 'research.pdf',
    })
    const onCopyFilePath = vi.fn()
    const onRevealFile = vi.fn()
    const onRenameFilename = vi.fn()

    renderDocumentList({
      allDocumentsFileVisibility: { pdfs: true, images: false, unsupported: false },
      entries: [pdfEntry],
      onCopyFilePath,
      onRenameFilename,
      onRevealFile,
    })

    fireEvent.contextMenu(screen.getByTestId('pdf-file-item'))

    expect(screen.getByTestId("document-list-context-menu")).toBeInTheDocument()
    expect(screen.queryByText('Mark as Organized')).not.toBeInTheDocument()
    expect(screen.queryByText('Rename filename')).not.toBeInTheDocument()
    expect(screen.getByText('Reveal in Finder')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Copy file path'))
    expect(onCopyFilePath).toHaveBeenCalledWith(pdfEntry.path)
  })

  it('hides the git URL action for notes without a remote', () => {
    renderDocumentList({
      canCopyGitUrl: () => false,
      onCopyGitUrl: vi.fn(),
      onCopyFilePath: vi.fn(),
    })

    fireEvent.contextMenu(screen.getByText('Build Ink App'))

    expect(screen.queryByText('Copy git URL')).not.toBeInTheDocument()
  })

  it('keeps note actions visible when opened near the bottom-right viewport edge', () => {
    setViewportSize(1024, 768)
    renderDocumentList({
      onOpenInNewWindow: vi.fn(),
      onBulkDeletePermanently: vi.fn(),
    })

    fireEvent.contextMenu(screen.getByText('Build Ink App'), { clientX: 1000, clientY: 740 })

    const menu = screen.getByTestId("document-list-context-menu")
    expect(menu.style.left).toBe('')
    expect(menu.style.top).toBe('')
    expect(menu).toHaveStyle({
      bottom: '28px',
      maxHeight: '732px',
      right: '24px',
    })
  })

  it('caps note actions to the available viewport space from a mid-height right-click', () => {
    setViewportSize(420, 320)
    renderDocumentListWithFullActionMenu()

    fireEvent.contextMenu(screen.getByText('Build Ink App'), { clientX: 271, clientY: 157 })

    const menu = screen.getByTestId("document-list-context-menu")
    expect(menu).toHaveStyle({
      maxHeight: '155px',
      overflowY: 'auto',
      right: '149px',
      top: '157px',
    })
  })
})
