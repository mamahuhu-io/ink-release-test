import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { useFileIndex } from './useFileIndex'

const backend = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: backend }))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true, mockInvoke: backend }))

describe('explicit document root round trips', () => {
  it.each(['/documents/attachments', '/other'])('reloads a removed root after returning from %s', async (otherPath) => {
    const root = { path: '/documents', label: 'Documents', available: true }
    const other = { path: otherPath, label: 'Other', available: true }
    const document = normalizeFileEntry({ path: '/documents/saved.md', title: 'Saved' }, root.path)
    backend.mockReset()
    backend.mockImplementation(async (command: string, args?: { path?: string }) => {
      if (command === 'list_document_files' || command === 'refresh_document_index') {
        return args?.path === root.path ? [document] : []
      }
      return ['get_modified_files', 'list_document_folders', 'list_views'].includes(command) ? [] : null
    })
    const { result, rerender } = renderHook(
      ({ selected, roots }) => useFileIndex(selected.path, roots, roots),
      { initialProps: { selected: root, roots: [root] } },
    )
    await waitFor(() => expect(result.current.entries.map(entry => entry.path)).toEqual([document.path]))
    rerender({ selected: other, roots: [other] })
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
      expect(result.current.entries).toEqual([])
    })
    rerender({ selected: root, roots: [root] })
    await waitFor(() => expect(result.current.entries.map(entry => entry.path)).toEqual([document.path]))
  })
})
