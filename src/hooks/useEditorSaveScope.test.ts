import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useEditorSave } from './useEditorSave'
import type { DocumentWriteScope } from '../utils/documentPathScope'

const write = vi.hoisted(() => vi.fn().mockResolvedValue(null))
vi.mock('../mock-tauri/index', () => ({ isTauri: () => false, mockInvoke: write, updateMockContent: vi.fn() }))

beforeEach(() => { vi.useFakeTimers(); write.mockClear() })
afterEach(() => { vi.useRealTimers() })

function setup() {
  const initial: DocumentWriteScope = { directories: [], files: ['/outside/chosen.md'] }
  return renderHook(({ scope }: { scope: DocumentWriteScope }) => useEditorSave({
    updateDocumentContent: vi.fn(), setTabs: vi.fn(), setToastMessage: vi.fn(), persistenceScope: scope,
  }), { initialProps: { scope: initial } })
}

it('retains a pending edit when another restored file expands the exact-file scope', async () => {
  const { result, rerender } = setup()
  act(() => { result.current.handleContentChange('/outside/chosen.md', 'unsaved edit') })
  rerender({ scope: { directories: [], files: ['/outside/chosen.md', '/another/document.md'] } })
  await act(async () => { await result.current.handleSave() })
  expect(write).toHaveBeenCalledWith('save_document_source', { path: '/outside/chosen.md', content: 'unsaved edit' })
})

it('does not write a pending document after its permission is removed', async () => {
  const { result, rerender } = setup()
  act(() => { result.current.handleContentChange('/outside/chosen.md', 'unsaved edit') })
  rerender({ scope: { directories: [], files: [] } })
  await act(async () => { await result.current.handleSave() })
  expect(write).not.toHaveBeenCalled()
})
