import type { RenderHookResult } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useDocumentActions, type DocumentActionsConfig } from './useDocumentActions'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))
vi.mock('./mockFrontmatterHelpers', () => ({
  updateMockFrontmatter: vi.fn().mockReturnValue('---\nupdated: true\n---\n'),
  deleteMockFrontmatterProperty: vi.fn().mockReturnValue('---\n---\n'),
}))

type DocumentActionsHookResult = RenderHookResult<ReturnType<typeof useDocumentActions>, unknown>['result']

function makeConfig(onFrontmatterPersisted: () => void): DocumentActionsConfig {
  return {
    addEntry: vi.fn(),
    removeEntry: vi.fn(),
    entries: [],
    setToastMessage: vi.fn(),
    updateEntry: vi.fn(),
    documentRootPath: '/test/vault',
    onFrontmatterPersisted,
  }
}

describe('useNoteActions frontmatter persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    {
      label: 'update',
      run: async (result: DocumentActionsHookResult) => {
        await result.current.handleUpdateFrontmatter('/vault/note.md', '_list_properties_display', ['Owner', 'Status'])
      },
    },
    {
      label: 'delete',
      run: async (result: DocumentActionsHookResult) => {
        await result.current.handleDeleteProperty('/vault/note.md', 'status')
      },
    },
  ])('notifies after a frontmatter $label completes', async ({ run }) => {
    const onFrontmatterPersisted = vi.fn()
    const { result } = renderHook(() => useDocumentActions(makeConfig(onFrontmatterPersisted)))

    await act(async () => {
      await run(result)
    })

    expect(onFrontmatterPersisted).toHaveBeenCalledTimes(1)
  })

  it.each([
    {
      label: 'update',
      run: async (result: DocumentActionsHookResult) => {
        await result.current.handleUpdateFrontmatter('/vault/note.md', 'status', 'Done')
      },
    },
    {
      label: 'delete',
      run: async (result: DocumentActionsHookResult) => {
        await result.current.handleDeleteProperty('/vault/note.md', 'status')
      },
    },
  ])('flushes pending raw content before a frontmatter $label', async ({ run }) => {
    const flushBeforeDocumentMutation = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useDocumentActions({
      ...makeConfig(vi.fn()),
      flushBeforeDocumentMutation,
    }))

    await act(async () => {
      await run(result)
    })

    expect(flushBeforeDocumentMutation).toHaveBeenCalledWith('/vault/note.md')
  })
})
