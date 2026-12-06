import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useLayoutEffect, useRef, useState } from 'react'
import { DocumentRecoverySurface } from './DocumentRecoverySurface'
import { useAppSave } from '../hooks/useAppSave'
import { clearPrefetchCache, useTabManagement } from '../hooks/useTabManagement'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { listDocumentDrafts, saveDocumentDraft } from '../utils/documentDrafts'

const storage = vi.hoisted(() => ({ disk: new Map<string, string>(), writes: vi.fn(), create: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  updateMockContent: vi.fn(),
  mockInvoke: async (command: string, args: { path: string; content: string }) => {
    if (command === 'read_document_source') return storage.disk.get(args.path) ?? ''
    if (command === 'create_document_source') {
      await storage.create(args.path, args.content)
      if (storage.disk.has(args.path)) throw new Error('Already exists')
      storage.disk.set(args.path, args.content)
    }
    if (command === 'save_document_source') {
      storage.writes(args.path, args.content)
      storage.disk.set(args.path, args.content)
    }
    return null
  },
}))
const original = normalizeFileEntry({ path: '/docs/original.md', filename: 'original.md' })
const other = normalizeFileEntry({ path: '/docs/other.md', filename: 'other.md' })
const draft = { path: original.path, content: 'pending recovery', updatedAt: 1 }

beforeEach(() => {
  localStorage.clear()
  clearPrefetchCache()
  storage.disk.clear()
  storage.disk.set(original.path, 'original on disk')
  storage.disk.set(other.path, 'other on disk')
  storage.writes.mockReset()
  storage.create.mockReset().mockResolvedValue(undefined)
})

function useRecoveryEditor() {
  const boundary = useRef<(path: string) => Promise<void>>(async () => {})
  const [unsaved, setUnsaved] = useState(new Set<string>())
  const documentActions = useTabManagement({ retainOpenTabs: true, beforeNavigate: path => boundary.current(path) })
  const save = useAppSave({
    updateEntry: vi.fn(), setTabs: documentActions.setTabs, handleSwitchTab: documentActions.handleSwitchTab,
    setToastMessage: vi.fn(), loadModifiedFiles: vi.fn(),
    trackUnsaved: path => setUnsaved(current => new Set(current).add(path)),
    clearUnsaved: path => setUnsaved(current => new Set([...current].filter(value => value !== path))),
    unsavedPaths: unsaved, tabs: documentActions.tabs, activeTabPath: documentActions.activeTabPath,
    handleRenameDocument: vi.fn(), handleRenameFilename: vi.fn(), replaceEntry: vi.fn(),
    resolvedPath: '/docs', initialH1AutoRenameEnabled: false,
  })
  useLayoutEffect(() => { boundary.current = save.flushBeforeAction })
  return { documentActions, save, unsaved }
}

async function setup(activeEntry = original) {
  const hook = renderHook(useRecoveryEditor)
  await act(async () => { await hook.result.current.documentActions.handleSelectDocument(activeEntry) })
  act(() => { hook.result.current.save.handleContentChange(activeEntry.path, draft.content) })
  saveDocumentDraft(draft.path, draft.content)
  const flush = vi.fn()
  const view = render(<DocumentRecoverySurface
    appLocale="en" documentWindowParams={null} documentRoots={{ paths: ['/docs'] }}
    documentAccess={{ files: [], authorizeFile: async path => path }}
    folderNavigation={{ loaded: true }} documentFiles={{ openingFile: false }}
    fileIndex={{ isLoading: false, addEntry: vi.fn() }} documentActions={hook.result.current.documentActions}
    completeDraftRecovery={hook.result.current.save.completeDraftRecovery}
    flushPendingEditorContentRef={{ current: flush }} flushPendingRawContentRef={{ current: flush }}
    loadDocumentEntry={async path => normalizeFileEntry({ path, filename: path.split('/').pop() })}
  />)
  const button = await screen.findByRole('button', { name: 'Recover copies' })
  return { ...hook, view, button, flush }
}

it('recovers the pending active buffer without writing the original on recovery, navigation, save or exit flush', async () => {
  const { result, button, flush } = await setup()
  fireEvent.click(button)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  const copy = [...storage.disk.keys()].find(path => path.includes('-recovered-'))
  expect(copy).toBeDefined()
  expect(storage.disk.get(copy ?? '')).toBe(draft.content)
  expect(storage.disk.get(original.path)).toBe('original on disk')
  expect(result.current.documentActions.activeTabPath).toBe(copy)
  expect(result.current.unsaved.has(original.path)).toBe(false)
  expect(flush).toHaveBeenCalledWith(original.path)
  await act(async () => {
    await result.current.save.handleSave()
    await result.current.documentActions.handleSelectDocument(other)
    await result.current.save.savePending()
    await result.current.documentActions.handleSelectDocument(original)
  })
  expect(result.current.documentActions.tabs.find(tab => tab.entry.path === original.path)?.content).toBe('original on disk')
  expect(storage.writes).not.toHaveBeenCalled()
})

it('retains the buffer and recovery journal when exclusive copy creation fails', async () => {
  storage.create.mockRejectedValue(new Error('Disk full'))
  const { result, button } = await setup()
  fireEvent.click(button)
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Disk full'))
  expect(result.current.documentActions.activeTabPath).toBe(original.path)
  expect(result.current.unsaved.has(original.path)).toBe(true)
  expect(listDocumentDrafts(['/docs'])).toHaveLength(1)
  expect(storage.disk.get(original.path)).toBe('original on disk')
})

it('keeps newer edits and their snapshot when edits arrive during copy creation', async () => {
  const { result, button } = await setup()
  storage.create.mockImplementation(async () => {
    act(() => { result.current.save.handleContentChange(original.path, 'newer pending edit') })
    saveDocumentDraft(original.path, 'newer pending edit')
  })
  fireEvent.click(button)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(result.current.documentActions.activeTabPath).toBe(original.path)
  expect(result.current.documentActions.tabs.find(tab => tab.entry.path === original.path)?.content).toBe('newer pending edit')
  expect(result.current.unsaved.has(original.path)).toBe(true)
  expect(listDocumentDrafts(['/docs']).map(item => item.content)).toEqual(['newer pending edit'])
  expect(storage.writes).not.toHaveBeenCalled()
  expect(storage.disk.get(original.path)).toBe('original on disk')
  await act(async () => { await result.current.save.handleSave() })
  expect(storage.disk.get(original.path)).toBe('newer pending edit')
})

it('does not navigate away from or consume an unrelated active pending document', async () => {
  const { result, button } = await setup(other)
  fireEvent.click(button)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(result.current.documentActions.activeTabPath).toBe(other.path)
  expect(result.current.unsaved.has(other.path)).toBe(true)
  expect(storage.writes).not.toHaveBeenCalled()
  await act(async () => { await result.current.save.handleSave() })
  expect(storage.disk.get(other.path)).toBe(draft.content)
  expect(storage.disk.get(original.path)).toBe('original on disk')
})

it('recovers multiple snapshots without saving either original or losing the selected copy', async () => {
  saveDocumentDraft(other.path, 'second recovered draft')
  const { result, button } = await setup()
  fireEvent.click(button)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  const copies = [...storage.disk.entries()].filter(([path]) => path.includes('-recovered-'))
  expect(copies.map(([, content]) => content).sort()).toEqual([draft.content, 'second recovered draft'].sort())
  expect(storage.disk.get(original.path)).toBe('original on disk')
  expect(storage.disk.get(other.path)).toBe('other on disk')
  expect(result.current.documentActions.tabs.filter(tab => tab.entry.path.includes('-recovered-'))).toHaveLength(2)
  expect(result.current.documentActions.activeTabPath).toContain('original-recovered-')
  expect(storage.writes).not.toHaveBeenCalled()
})
