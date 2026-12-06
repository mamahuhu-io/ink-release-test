import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { mockInvoke } from '../mock-tauri/index'
import { useDocumentFileAccess } from './useDocumentFileAccess'

vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: vi.fn() }))
beforeEach(() => vi.mocked(mockInvoke).mockImplementation(async (_command, args) => args?.path))

it('establishes exact file access when a separate document window starts', async () => {
  const { result } = renderHook(() => useDocumentFileAccess('/outside/document.md'))
  await waitFor(() => expect(result.current.files).toEqual(['/outside/document.md']))
  expect(mockInvoke).toHaveBeenCalledWith('authorize_document_file', { path: '/outside/document.md' })
})
