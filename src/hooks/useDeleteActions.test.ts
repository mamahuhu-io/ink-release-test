import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useDeleteActions } from './useDeleteActions'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri/index'
import type { AppLocale } from '../lib/i18n'

vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn(),
}))

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const { mockInvoke } = await import('../mock-tauri/index')
const mockInvokeFn = mockInvoke as ReturnType<typeof vi.fn>

describe('useDeleteActions', () => {
  let onDeselectDocument: ReturnType<typeof vi.fn>
  let removeEntry: ReturnType<typeof vi.fn>
  let removeEntries: ReturnType<typeof vi.fn>
  let resolveDocumentRootPathForPath: ReturnType<typeof vi.fn>
  let refreshModifiedFiles: ReturnType<typeof vi.fn>
  let reloadDocumentRoot: ReturnType<typeof vi.fn>
  let setToastMessage: ReturnType<typeof vi.fn>

  beforeEach(() => {
    onDeselectDocument = vi.fn()
    removeEntry = vi.fn()
    removeEntries = vi.fn()
    resolveDocumentRootPathForPath = vi.fn()
    refreshModifiedFiles = vi.fn().mockResolvedValue(undefined)
    reloadDocumentRoot = vi.fn().mockResolvedValue(undefined)
    setToastMessage = vi.fn()
    mockInvokeFn.mockReset()
    vi.mocked(isTauri).mockReturnValue(false)
    vi.mocked(invoke).mockReset()
  })

  function renderDeleteActions(options: { locale?: AppLocale; resolveDocumentRootPathForPath?: (path: string) => string | null | undefined } = {}) {
    return renderHook(({ locale }) =>
      useDeleteActions({
        locale,
        onDeselectDocument,
        removeEntry,
        removeEntries,
        resolveDocumentRootPathForPath: options.resolveDocumentRootPathForPath,
        refreshModifiedFiles,
        reloadDocumentRoot,
        setToastMessage,
      }),
      { initialProps: { locale: options.locale } },
    )
  }

  async function openDeleteDialog(
    result: ReturnType<typeof renderDeleteActions>['result'],
    paths: string[],
  ) {
    if (paths.length === 1) {
      await act(async () => {
        await result.current.handleDeleteDocument(paths[0])
      })
      return
    }

    act(() => {
      result.current.handleBulkDeletePermanently(paths)
    })
  }

  async function confirmCurrentDelete(result: ReturnType<typeof renderDeleteActions>['result']) {
    await act(async () => {
      const confirmation = result.current.confirmDelete
      expect(confirmation).not.toBeNull()
      if (!confirmation) throw new Error('Expected delete confirmation')
      await confirmation.onConfirm()
    })
  }

  async function confirmDeleteAndExpectBatchCall(paths: string[], deletedPaths = paths) {
    mockInvokeFn.mockResolvedValue(deletedPaths)
    const { result } = renderDeleteActions()

    await openDeleteDialog(result, paths)
    await confirmCurrentDelete(result)

    expect(result.current.confirmDelete).toBeNull()
    expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", { paths })

    return { result }
  }

  // --- deleteNoteFromDisk ---

  describe('deleteNoteFromDisk', () => {
    it('invokes batch_delete_notes, updates pending state, and returns true', async () => {
      let resolveDelete: ((paths: string[]) => void) | null = null
      mockInvokeFn.mockImplementation(() => new Promise((resolve) => {
        resolveDelete = resolve as (paths: string[]) => void
      }))
      const { result } = renderDeleteActions()
      let okPromise: Promise<boolean> | undefined

      act(() => {
        okPromise = result.current.deleteDocumentFromDisk('/vault/a.md')
      })

      expect(result.current.pendingDeleteCount).toBe(1)
      expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", { paths: ['/vault/a.md'] })
      expect(onDeselectDocument).toHaveBeenCalledWith('/vault/a.md')
      expect(removeEntries).toHaveBeenCalledWith(['/vault/a.md'])
      expect(removeEntry).not.toHaveBeenCalled()
      expect(setToastMessage).toHaveBeenNthCalledWith(1, 'Deleting document…')

      let ok: boolean | undefined
      await act(async () => {
        resolveDelete?.(['/vault/a.md'])
        ok = await okPromise
      })

      expect(ok).toBe(true)
      expect(result.current.pendingDeleteCount).toBe(0)
      expect(refreshModifiedFiles).toHaveBeenCalledTimes(1)
      expect(setToastMessage).toHaveBeenLastCalledWith('Document permanently deleted')
    })

    it('passes the owning document root when deleting a file outside the default root', async () => {
      mockInvokeFn.mockResolvedValue(['/team/a.md'])
      resolveDocumentRootPathForPath.mockReturnValue('/team')
      const { result } = renderDeleteActions({ resolveDocumentRootPathForPath })

      await act(async () => {
        await result.current.deleteDocumentFromDisk('/team/a.md')
      })

      expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", {
        paths: ['/team/a.md'],
        documentRootPath: '/team',
      })
    })

    it('uses the owning document root in the native async deletion request', async () => {
      vi.mocked(isTauri).mockReturnValue(true)
      vi.mocked(invoke).mockResolvedValue(['/team/a.md'])
      resolveDocumentRootPathForPath.mockReturnValue('/team')
      const { result } = renderDeleteActions({ resolveDocumentRootPathForPath })
      await act(async () => { await result.current.deleteDocumentFromDisk('/team/a.md') })
      expect(invoke).toHaveBeenCalledWith("batch_delete_documents_async", {
        paths: ['/team/a.md'],
        documentRootPath: '/team',
      })
      expect(mockInvokeFn).not.toHaveBeenCalled()
      expect(refreshModifiedFiles).toHaveBeenCalledTimes(1)
      expect(onDeselectDocument).toHaveBeenCalledWith('/team/a.md')
    })

    it('reloads the document root and returns false on failure', async () => {
      mockInvokeFn.mockRejectedValue(new Error('disk full'))
      const { result } = renderDeleteActions()
      let ok: boolean | undefined
      await act(async () => {
        ok = await result.current.deleteDocumentFromDisk('/vault/a.md')
      })
      expect(ok).toBe(false)
      expect(reloadDocumentRoot).toHaveBeenCalledTimes(1)
      expect(refreshModifiedFiles).toHaveBeenCalledTimes(1)
      expect(setToastMessage).toHaveBeenCalledWith(expect.stringContaining('Failed to delete'))
    })
  })

  // --- handleDeleteNote ---

  describe('handleDeleteNote', () => {
    it('sets confirmDelete dialog state', async () => {
      const { result } = renderDeleteActions()
      await openDeleteDialog(result, ['/vault/a.md'])
      expect(result.current.confirmDelete).not.toBeNull()
      expect(result.current.confirmDelete?.title).toBe('Delete permanently?')
    })

    it('onConfirm deletes the note and clears dialog', async () => {
      await confirmDeleteAndExpectBatchCall(['/vault/a.md'])
      expect(setToastMessage).toHaveBeenCalledWith('Document permanently deleted')
    })
  })

  // --- handleBulkDeletePermanently ---

  describe('handleBulkDeletePermanently', () => {
    it.each([
      { paths: ['/vault/a.md'], expectedTitle: 'Delete 1 document permanently?' },
      { paths: ['/vault/a.md', '/vault/b.md'], expectedTitle: 'Delete 2 documents permanently?' },
    ])('sets confirmDelete title for $expectedTitle', ({ paths, expectedTitle }) => {
      const { result } = renderDeleteActions()
      act(() => {
        result.current.handleBulkDeletePermanently(paths)
      })
      expect(result.current.confirmDelete?.title).toBe(expectedTitle)
    })

    it('onConfirm deletes all paths in one backend call and shows toast', async () => {
      await confirmDeleteAndExpectBatchCall(['/vault/a.md', '/vault/b.md'])
      expect(removeEntries).toHaveBeenCalledWith(['/vault/a.md', '/vault/b.md'])
      expect(setToastMessage).toHaveBeenCalledWith('2 documents permanently deleted')
    })

    it('splits bulk deletes by owning document root path', async () => {
      mockInvokeFn.mockImplementation(async (_command, args: { paths: string[] }) => args.paths)
      resolveDocumentRootPathForPath.mockImplementation((path: string) => path.startsWith('/team') ? '/team' : '/personal')
      const { result } = renderDeleteActions({ resolveDocumentRootPathForPath })

      act(() => {
        result.current.handleBulkDeletePermanently(['/personal/a.md', '/team/b.md'])
      })
      await confirmCurrentDelete(result)

      expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", {
        paths: ['/personal/a.md'],
        documentRootPath: '/personal',
      })
      expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", {
        paths: ['/team/b.md'],
        documentRootPath: '/team',
      })
      expect(setToastMessage).toHaveBeenCalledWith('2 documents permanently deleted')
    })

    it('reloads the note list when a batch delete only partially succeeds', async () => {
      await confirmDeleteAndExpectBatchCall(['/vault/a.md', '/vault/b.md'], ['/vault/a.md'])

      expect(reloadDocumentRoot).toHaveBeenCalledTimes(1)
      expect(refreshModifiedFiles).toHaveBeenCalledTimes(1)
      expect(setToastMessage).toHaveBeenLastCalledWith(
        'Deleted 1 of 2 documents. The file list was reloaded to restore items that could not be deleted.',
      )
    })
  })

  it('uses the selected locale after rerender without executing a canceled confirmation', async () => {
    const { result, rerender } = renderDeleteActions({ locale: 'en' })
    rerender({ locale: 'zh-CN' })
    await openDeleteDialog(result, ['/docs/a.md'])
    expect(result.current.confirmDelete?.title).toBe('永久删除？')
    expect(result.current.confirmDelete?.message).toBe('确认永久删除？此操作无法撤销。如果此文件曾提交到 Git，可从 Git 历史记录恢复。')
    act(() => result.current.setConfirmDelete(null))
    expect(mockInvokeFn).not.toHaveBeenCalled()
    expect(removeEntries).not.toHaveBeenCalled()
  })

  it.each([
    { paths: ['/docs/a.md'], deleted: [], expected: '删除文档失败。文件列表已重新加载。' },
    { paths: ['/docs/a.md', '/docs/b.md'], deleted: [], expected: '删除 2 个文档失败。文件列表已重新加载。' },
    { paths: ['/docs/a.md', '/docs/b.md'], deleted: ['/docs/a.md'], expected: '已删除 2 个文档中的 1 个。文件列表已重新加载，以恢复未能删除的项目。' },
  ])('localizes incomplete deletion while retaining reconciliation: $expected', async ({ paths, deleted, expected }) => {
    mockInvokeFn.mockResolvedValue(deleted)
    const { result } = renderDeleteActions({ locale: 'zh-CN' })
    await openDeleteDialog(result, paths)
    await confirmCurrentDelete(result)
    expect(setToastMessage).toHaveBeenLastCalledWith(expected)
    expect(reloadDocumentRoot).toHaveBeenCalledOnce()
    expect(refreshModifiedFiles).toHaveBeenCalledOnce()
    expect(result.current.pendingDeleteCount).toBe(0)
  })

  it.each([
    { paths: ['/docs/a.md'], progress: '正在删除文档…', success: '文档已永久删除', failure: '删除文档失败：Error: denied' },
    { paths: ['/docs/a.md', '/docs/b.md'], progress: '正在删除 2 个文档…', success: '已永久删除 2 个文档', failure: '删除 2 个文档失败：Error: denied' },
  ])('localizes progress, success and raw failure for $paths', async ({ paths, progress, success, failure }) => {
    mockInvokeFn.mockResolvedValueOnce(paths).mockRejectedValueOnce(new Error('denied'))
    const { result } = renderDeleteActions({ locale: 'zh-CN' })
    await openDeleteDialog(result, paths)
    await confirmCurrentDelete(result)
    expect(setToastMessage).toHaveBeenCalledWith(progress)
    expect(setToastMessage).toHaveBeenLastCalledWith(success)
    await openDeleteDialog(result, paths)
    await confirmCurrentDelete(result)
    expect(setToastMessage).toHaveBeenLastCalledWith(failure)
    expect(mockInvokeFn).toHaveBeenCalledWith("batch_delete_documents", { paths })
  })

  it('keeps an empty bulk confirmation a no-op without backend or optimistic mutations', async () => {
    const { result } = renderDeleteActions({ locale: 'zh-CN' })
    act(() => result.current.handleBulkDeletePermanently([]))
    await confirmCurrentDelete(result)
    expect(mockInvokeFn).not.toHaveBeenCalled()
    expect(removeEntry).not.toHaveBeenCalled()
    expect(removeEntries).not.toHaveBeenCalled()
    expect(setToastMessage).not.toHaveBeenCalled()
    expect(result.current.pendingDeleteCount).toBe(0)
  })

  // --- setConfirmDelete ---

  describe('setConfirmDelete', () => {
    it('can clear confirmDelete via setConfirmDelete(null)', async () => {
      const { result } = renderDeleteActions()
      await openDeleteDialog(result, ['/vault/a.md'])
      expect(result.current.confirmDelete).not.toBeNull()
      act(() => {
        result.current.setConfirmDelete(null)
      })
      expect(result.current.confirmDelete).toBeNull()
    })
  })
})
