import { makeRenameEntry } from '../test-utils/documentEntryFixtures'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { workspaceIdentityFromDocumentRoot } from '../utils/workspaces'
import { useDocumentRename } from './useDocumentRename'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({ isTauri: vi.fn(() => false), mockInvoke: vi.fn() }))

const setToastMessage = vi.fn()
const setTabs = vi.fn()
const activeTabPathRef = { current: null as string | null }
const handleSwitchTab = vi.fn()
const updateTabContent = vi.fn()
beforeEach(() => { vi.clearAllMocks(); vi.mocked(isTauri).mockReturnValue(false) })

it.each([
  { root: '/chosen/folder-a/', updated: 0, failed: 0, locale: 'en' as const, message: 'Moved to "folder-a".' },
  { root: '/chosen/folder-a', updated: 2, failed: 0, locale: 'en' as const, message: 'Moved to "folder-a". Files with updated links: 2.' },
  { root: '/chosen/folder-a', updated: 0, failed: 1, locale: 'en' as const, message: 'Moved to "folder-a". Files needing manual link updates: 1.' },
  { root: '/chosen/folder-a', updated: 2, failed: 1, locale: 'en' as const, message: 'Moved to "folder-a". Files with updated links: 2. Files needing manual link updates: 1.' },
  { root: '/', updated: 0, failed: 0, locale: 'en' as const, message: 'Moved to "/".' },
  { root: 'C:\\work\\资料', updated: 0, failed: 0, locale: 'zh-CN' as const, message: '已移动到“资料”。' },
])('names the actual destination root $root in move feedback ($updated updated, $failed failed)', async ({ root, updated, failed, locale, message }) => {
  const base = root.replaceAll('\\', '/').replace(/\/+$/u, '')
  const path = `${base}/notes/topic.md`
  const entry = makeRenameEntry({ path, filename: 'topic.md', workspace: workspaceIdentityFromDocumentRoot({ path: root, label: 'Registered root' }) })
  vi.mocked(mockInvoke).mockImplementation(async (command: string) => {
    if (command === 'move_document_to_folder') return { new_path: `${base}/topic.md`, updated_files: updated, failed_updates: failed }
    if (command === 'read_document_source') return '# Topic\n'
    return ''
  })
  const { result } = renderHook(() => useDocumentRename(
    { entries: [entry], setToastMessage, locale },
    { tabs: [], setTabs, activeTabPathRef, handleSwitchTab, updateTabContent },
  ))
  await act(() => result.current.handleMoveDocumentToFolder(path, '/', '/different-selected-root', vi.fn()))
  expect(mockInvoke).toHaveBeenCalledWith('move_document_to_folder', expect.objectContaining({ folder_path: '', document_root_path: root }))
  expect(setToastMessage).toHaveBeenCalledWith(message)
})

