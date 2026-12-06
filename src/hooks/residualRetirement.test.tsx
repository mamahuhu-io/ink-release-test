import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { useAppSave } from './useAppSave'
import { useSidebarDocumentDropTargets } from './useSidebarDocumentDropTargets'
import { writeDocumentDragData, clearDraggedDocumentPath } from '../utils/documentDragDrop'
import { buildSettingsCommands } from './commands/settingsCommands'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => undefined) }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true, mockInvoke: vi.fn(), updateMockContent: vi.fn() }))

function DropSurface({ move }: { move: (path: string, folder: string) => Promise<void> }) {
  useSidebarDocumentDropTargets({
    canDropDocumentOnFolder: () => true,
    moveDocumentToFolder: move,
  })
  return <><div data-testid="retired-target" data-document-drop-type="Project" /><div data-testid="folder-target" data-document-drop-folder="drafts" /></>
}

function transfer(): DataTransfer {
  const data = new Map<string, string>()
  return { getData: (key: string) => data.get(key) ?? '', setData: (key: string, value: string) => { data.set(key, value) }, dropEffect: 'none' } as DataTransfer
}

describe('residual workflow retirement', () => {
  it('ignores a retired type drop and still accepts a folder move', () => {
    const move = vi.fn(async () => {})
    render(<DropSurface move={move} />)
    const dataTransfer = transfer()
    writeDocumentDragData(dataTransfer, '/docs/draft.md')
    fireEvent.drop(screen.getByTestId('retired-target'), { dataTransfer })
    expect(move).not.toHaveBeenCalled()
    writeDocumentDragData(dataTransfer, '/docs/draft.md')
    fireEvent.drop(screen.getByTestId('folder-target'), { dataTransfer })
    expect(move).toHaveBeenCalledWith('/docs/draft.md', 'drafts')
    clearDraggedDocumentPath()
  })

  it('never schedules H1 renaming while saving an untitled document', async () => {
    vi.useFakeTimers()
    try {
      const entry = normalizeFileEntry({ path: '/docs/untitled-document-123.md', filename: 'untitled-document-123.md' })
      const options = {
        updateEntry: vi.fn(), setTabs: vi.fn(), handleSwitchTab: vi.fn(), setToastMessage: vi.fn(),
        loadModifiedFiles: vi.fn(), clearUnsaved: vi.fn(), unsavedPaths: new Set<string>(),
        tabs: [{ entry, content: '# Heading\nBody' }], activeTabPath: entry.path,
        handleRenameDocument: vi.fn(), handleRenameFilename: vi.fn(), replaceEntry: vi.fn(),
        resolvedPath: '/docs', initialH1AutoRenameEnabled: true,
      }
      const { result } = renderHook(() => useAppSave(options))
      act(() => result.current.handleContentChange(entry.path, '# Heading\nBody'))
      await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
      expect(invoke).toHaveBeenCalledWith('save_document_source', expect.objectContaining({ path: entry.path }))
      expect(invoke).not.toHaveBeenCalledWith('auto_rename_untitled', expect.anything())
      expect(options.handleSwitchTab).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not construct a command for the removed H1 setting', () => {
    const commands = buildSettingsCommands({ onOpenSettings: vi.fn() })
    expect(commands.map(command => command.id)).not.toContain('open-h1-auto-rename-setting')
    expect(commands.map(command => command.id)).toContain('open-settings')
  })
})
