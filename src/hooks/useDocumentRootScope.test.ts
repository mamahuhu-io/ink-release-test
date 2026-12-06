import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { mockInvoke } from '../mock-tauri/index'
import { useDocumentRootScope } from './useDocumentRootScope'

vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: vi.fn() }))

const roots = [
  { path: '/parent', label: 'Parent' },
  { path: '/parent/docs', label: 'Documents', shortLabel: 'DOC', color: 'blue', icon: '📄' },
]

beforeEach(() => { vi.clearAllMocks(); vi.mocked(mockInvoke).mockResolvedValue('synced') })

describe('explicit document root scope', () => {
  it('indexes only the selected directory even when other folder metadata is present', () => {
    const { result } = renderHook(() => useDocumentRootScope({ roots, documentRootPath: '/parent/docs', loaded: false, windowMode: false }))
    expect(result.current.indexedRoots).toEqual([roots[1]])
    expect(result.current.folderRoots).toEqual([roots[1]])
    expect(result.current.visibleRootPaths).toEqual(['/parent/docs'])
    expect(result.current.writableRootPaths).toEqual(['/parent/docs'])
  })

  it('keeps explicit selection when it has no history entry', () => {
    const { result } = renderHook(() => useDocumentRootScope({ roots, documentRootPath: '/new/folder', loaded: false, windowMode: false }))
    expect(result.current.indexedRoots).toEqual([{ path: '/new/folder', label: 'folder' }])
  })

  it('does not infer a selection from recent folders', () => {
    const { result } = renderHook(() => useDocumentRootScope({ roots, documentRootPath: '', loaded: false, windowMode: false }))
    expect(result.current.indexedRoots).toEqual([])
    expect(result.current.visibleRootPaths).toEqual([])
    expect(result.current.writableRootPaths).toEqual([])
  })

  it('retains the selected unavailable root for its availability check', () => {
    const unavailable = { ...roots[1], available: false }
    const { result } = renderHook(() => useDocumentRootScope({ roots: [unavailable], documentRootPath: unavailable.path, loaded: false, windowMode: false }))
    expect(result.current.indexedRoots).toEqual([unavailable])
  })

  it('does not propagate graph aliases or mount flags into document roots', () => {
    const metadata = { ...roots[1], alias: 'knowledge', mounted: false, managedDefault: true }
    const { result } = renderHook(() => useDocumentRootScope({ roots: [metadata], documentRootPath: metadata.path, loaded: false, windowMode: false }))
    const indexed = result.current.indexedRoots?.[0]
    expect(indexed).toEqual(roots[1])
    expect(indexed).not.toHaveProperty('alias')
    expect(indexed).not.toHaveProperty('mounted')
    expect(indexed).not.toHaveProperty('managedDefault')
  })

  it('does not change the directory bridge in an individual document window', () => {
    const { result } = renderHook(() => useDocumentRootScope({ roots, documentRootPath: '/parent/docs', loaded: true, windowMode: true }))
    expect(result.current.indexedRoots).toBeUndefined()
    expect(result.current.folderRoots).toBeUndefined()
    expect(result.current.inspectorRoots).toEqual([])
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('sends only the explicitly selected root to the existing bridge contract', async () => {
    renderHook(() => useDocumentRootScope({ roots, documentRootPath: '/parent/docs', loaded: true, windowMode: false }))
    await waitFor(() => expect(mockInvoke).toHaveBeenCalledWith('sync_document_root_mcp_bridge', { documentRootPath: '/parent/docs', documentRootPaths: ['/parent/docs'] }))
  })
})
