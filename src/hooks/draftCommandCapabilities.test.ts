import { expect, it, vi } from 'vitest'
import { buildDocumentCommands } from './commands/documentCommands'
import { buildViewCommands } from './commands/viewCommands'

it('keeps pathless save and source switching available without file commands or a fake path', () => {
  const save = vi.fn()
  const commands = buildDocumentCommands({ hasActiveDocument: false, hasActiveBuffer: true, activeTabPath: null, onCreateDocument: vi.fn(), onSave: save, onPastePlainText: vi.fn(), onDeleteDocument: vi.fn() })
  const saveCommand = commands.find(command => command.id === 'save-document')
  expect(saveCommand?.enabled).toBe(true)
  saveCommand?.execute()
  expect(save).toHaveBeenCalledOnce()
  expect(commands.find(command => command.id === 'delete-document')?.enabled).toBe(false)
  const views = buildViewCommands({ hasActiveDocument: true, activeDocumentModified: false, onSetViewMode: vi.fn(), onToggleInspector: vi.fn(), onToggleRawEditor: vi.fn(), zoomLevel: 1, onZoomIn: vi.fn(), onZoomOut: vi.fn(), onZoomReset: vi.fn() })
  expect(views.find(command => command.id === 'toggle-raw-editor')?.enabled).toBe(true)
})
