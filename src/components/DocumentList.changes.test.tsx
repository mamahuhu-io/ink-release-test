import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DocumentList } from './DocumentList'
import type { ModifiedFile, DocumentNavigationSelection, FileEntry } from '../types'
import { allSelection, mockEntries, renderDocumentList } from '../test-utils/documentListTestUtils'

function getDocumentRow(title: string): Element {
  const row = screen.getByText(title).closest('[data-document-path]')
  if (!row) throw new Error('Expected document row')
  return row
}

const changesSelection: DocumentNavigationSelection = { kind: 'filter', filter: 'changes' }

function changeFile(
  entry: FileEntry,
  status: ModifiedFile['status'],
  overrides: Partial<ModifiedFile> = {},
): ModifiedFile {
  return {
    path: entry.path,
    relativePath: entry.path.replace('/Users/example/Ink/', ''),
    status,
    ...overrides,
  }
}

const modifiedFiles = [
  changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
  changeFile(mockEntries[1], 'modified', { addedLines: 5, deletedLines: 2 }),
]

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
}

describe('DocumentList changes view', () => {
  it('shows only modified notes in changes view with note titles and filenames', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.getByText('26q1-ink-app.md')).toBeInTheDocument()
    expect(screen.getByText('facebook-ads-strategy.md')).toBeInTheDocument()
    expect(screen.queryByText('Matteo Cellini')).not.toBeInTheDocument()
    expect(screen.queryByText('Kickoff Meeting')).not.toBeInTheDocument()
  })

  it('shows the changes header title', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Changes')).toBeInTheDocument()
  })

  it('shows a repository selector in changes view when multiple repositories are available', () => {
    renderDocumentList({
      selection: changesSelection,
      modifiedFiles,
      gitRepositories: [
        { path: '/default', label: 'Default', defaultForNewNotes: true },
        { path: '/work', label: 'Work', defaultForNewNotes: false },
      ],
      selectedGitRepositoryPath: '/work',
      onGitRepositoryChange: vi.fn(),
    })

    expect(screen.getByTestId('changes-repository-select')).toBeInTheDocument()
    expect(screen.getByText('Work')).toBeInTheDocument()
  })

  it('shows an empty state when no modified files exist', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles: [] })
    expect(screen.getByText('No pending changes')).toBeInTheDocument()
  })

  it('updates the list when modifiedFiles changes', () => {
    const { rerender, props } = renderDocumentList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()

    rerender(<DocumentList {...props} modifiedFiles={[modifiedFiles[0]]} />)
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.queryByText('Facebook Ads Strategy')).not.toBeInTheDocument()
  })

  it('uses modifiedFiles for filtering even when getNoteStatus is also provided', () => {
    const getDocumentStatus = (path: string) => modifiedFiles.some((file) => file.path === path) ? 'modified' as const : 'clean' as const
    renderDocumentList({ selection: changesSelection, modifiedFiles, getDocumentStatus })

    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.queryByText('matteo-cellini.md')).not.toBeInTheDocument()
  })

  it('matches entries by relative path suffix across machines', () => {
    const crossMachineEntries: FileEntry[] = mockEntries.map((entry) => ({
      ...entry,
      path: entry.path.replace('/Users/example/Ink', '/Users/other-machine/OtherVault'),
    }))

    renderDocumentList({
      entries: crossMachineEntries,
      selection: changesSelection,
      modifiedFiles,
    })

    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.queryByText('matteo-cellini.md')).not.toBeInTheDocument()
  })

  it('shows the load error when modifiedFilesError is set', () => {
    renderDocumentList({
      selection: changesSelection,
      modifiedFiles: [],
      modifiedFilesError: 'git status failed: not a git repository',
    })

    expect(screen.getByText(/Failed to load changes/)).toBeInTheDocument()
    expect(screen.getByText(/git status failed/)).toBeInTheDocument()
  })

  it('shows untracked notes alongside modified notes', () => {
    const mixedFiles = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      changeFile(mockEntries[2], 'untracked', { addedLines: 3 }),
    ]

    renderDocumentList({ selection: changesSelection, modifiedFiles: mixedFiles })
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Matteo Cellini')).toBeInTheDocument()
    expect(screen.queryByText('Facebook Ads Strategy')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('change-stat-added').map((node) => node.textContent)).toEqual(
      expect.arrayContaining(['+42', '+3']),
    )
  })

  it('shows change-status icons for each modified file', () => {
    const mixedFiles = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      changeFile(mockEntries[2], 'untracked', { addedLines: 3 }),
    ]

    renderDocumentList({ selection: changesSelection, modifiedFiles: mixedFiles })
    expect(screen.getAllByTestId('change-status-icon')).toHaveLength(2)
  })

  it('shows deleted notes as rows when files are deleted', () => {
    const filesWithDeleted = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      { path: '/Users/example/Ink/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      { path: '/Users/example/Ink/note/also-gone.md', relativePath: 'note/also-gone.md', status: 'deleted' as const, deletedLines: 2 },
    ]

    renderDocumentList({ selection: changesSelection, modifiedFiles: filesWithDeleted })
    expect(screen.getByText('Build Ink App')).toBeInTheDocument()
    expect(screen.getByText('Gone')).toBeInTheDocument()
    expect(screen.getByText('gone.md')).toBeInTheDocument()
    expect(screen.getByText('Also Gone')).toBeInTheDocument()
    expect(screen.getByText('also-gone.md')).toBeInTheDocument()
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()
  })

  it('renders deleted rows with dimmed strikethrough styling', () => {
    renderDocumentList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/example/Ink/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
    })

    expect(screen.getByText('Gone')).toHaveClass('line-through')
    expect(screen.getByText('Gone')).toHaveClass('opacity-70')
    expect(screen.getByTestId('change-stat-deleted')).toHaveTextContent('-5')
  })

  it('does not show a deleted banner in or outside changes view', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles })
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()

    renderDocumentList({
      selection: allSelection,
      modifiedFiles: [
        { path: '/Users/example/Ink/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
    })
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()
  })

  it('shows the discard context menu when onDiscardFile is provided', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const documentItem = getDocumentRow('Build Ink App')
    fireEvent.contextMenu(documentItem)

    expect(screen.getByTestId('changes-context-menu')).toBeInTheDocument()
    expect(screen.getByTestId('changes-context-menu')).toHaveClass('z-[12000]')
    expect(screen.getByTestId('discard-changes-button')).toBeInTheDocument()
  })

  it('keeps the discard menu visible near the bottom-right viewport edge', () => {
    setViewportSize(320, 180)
    renderDocumentList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const documentItem = getDocumentRow('Build Ink App')

    fireEvent.contextMenu(documentItem, { clientX: 312, clientY: 176 })

    const menu = screen.getByTestId('changes-context-menu')
    expect(menu.style.left).toBe('')
    expect(menu.style.top).toBe('')
    expect(menu).toHaveStyle({
      bottom: '8px',
      maxHeight: '164px',
      right: '8px',
    })
  })

  it('shows the restore action for deleted rows in the context menu', () => {
    renderDocumentList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/example/Ink/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
      onDiscardFile: vi.fn(),
    })

    const documentItem = getDocumentRow('Gone')
    fireEvent.contextMenu(documentItem)

    expect(screen.getByTestId('changes-context-menu')).toBeInTheDocument()
    expect(screen.getByTestId('restore-document-button')).toBeInTheDocument()
  })

  it('does not show a context menu when discard is unavailable', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles })
    const documentItem = getDocumentRow('Build Ink App')
    fireEvent.contextMenu(documentItem)

    expect(screen.queryByTestId('changes-context-menu')).not.toBeInTheDocument()
  })

  it('shows the confirmation dialog after clicking discard changes', () => {
    renderDocumentList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const documentItem = getDocumentRow('Build Ink App')

    fireEvent.contextMenu(documentItem)
    fireEvent.click(screen.getByTestId('discard-changes-button'))

    const dialog = screen.getByTestId('discard-confirm-dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog.textContent).toContain('Build Ink App')
  })

  it('opens the restore context-menu action from Shift+F10 on highlighted deleted rows', () => {
    setViewportSize(1024, 768)
    renderDocumentList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/example/Ink/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
      onDiscardFile: vi.fn(),
    })

    const row = getDocumentRow('Gone')
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 200, 200, 100))
    const container = screen.getByTestId("document-list-container")
    act(() => {
      fireEvent.focus(container)
    })
    act(() => {
      fireEvent.keyDown(container, { key: 'F10', shiftKey: true })
    })

    expect(screen.getByTestId('changes-context-menu')).toHaveStyle({ left: '124px', top: '292px' })
    expect(screen.getByTestId('restore-document-button')).toBeInTheDocument()
  })

  it('calls onDiscardFile with the relative path when discard is confirmed', async () => {
    const onDiscardFile = vi.fn().mockResolvedValue(undefined)
    renderDocumentList({ selection: changesSelection, modifiedFiles, onDiscardFile })

    const documentItem = getDocumentRow('Build Ink App')
    act(() => {
      fireEvent.contextMenu(documentItem)
    })
    act(() => {
      fireEvent.click(screen.getByTestId('discard-changes-button'))
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('discard-confirm-button'))
      await Promise.resolve()
    })

    expect(onDiscardFile).toHaveBeenCalledWith('project/26q1-ink-app.md')
  })

  it('does not call onDiscardFile when cancel is clicked', () => {
    const onDiscardFile = vi.fn()
    renderDocumentList({ selection: changesSelection, modifiedFiles, onDiscardFile })

    const documentItem = getDocumentRow('Build Ink App')
    fireEvent.contextMenu(documentItem)
    fireEvent.click(screen.getByTestId('discard-changes-button'))
    fireEvent.click(screen.getByText('Cancel'))

    expect(onDiscardFile).not.toHaveBeenCalled()
  })
})
