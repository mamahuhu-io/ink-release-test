import { loadLocale } from '../lib/i18n'
import { act, renderHook, waitFor } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri } from '../mock-tauri/index'
import type { DocumentCreationConfig } from './useDocumentCreation'
import { useDocumentCreation } from './useDocumentCreation'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  addMockEntry: vi.fn(),
  updateMockContent: vi.fn(),
  trackMockChange: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(''),
}))

describe('immediate note persistence', () => {
  const addEntry = vi.fn()
  const removeEntry = vi.fn()
  const setToastMessage = vi.fn()
  const openTabWithContent = vi.fn()
  const makeConfig = (): DocumentCreationConfig => ({
    addEntry,
    removeEntry,
    entries: [],
    setToastMessage,
    documentRootPath: '/test/vault',
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  it('creates the backing file before opening the note', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockResolvedValueOnce(undefined)
    const addPendingSave = vi.fn()
    const removePendingSave = vi.fn()
    const onNewDocumentPersisted = vi.fn()
    const config = {
      ...makeConfig(),
      addPendingSave,
      removePendingSave,
      onNewDocumentPersisted,
    }
    const { result } = renderHook(() => useDocumentCreation(config, { openTabWithContent }))

    act(() => { result.current.handleCreateDocumentImmediate() })
    await waitFor(() => { expect(addEntry).toHaveBeenCalledOnce() })

    const createdPath = expect.stringMatching(/untitled-document-\d+\.md$/)
    expect(vi.mocked(invoke)).toHaveBeenCalledWith('create_document_source', {
      path: createdPath,
      content: '',
      documentRootPath: '/test/vault',
    })
    expect(addPendingSave).toHaveBeenCalledWith(createdPath)
    expect(removePendingSave).toHaveBeenCalledWith(createdPath)
    expect(onNewDocumentPersisted).toHaveBeenCalledWith(createdPath)
    expect(openTabWithContent).toHaveBeenCalledOnce()
    expect(vi.mocked(invoke).mock.invocationCallOrder[0]).toBeLessThan(
      openTabWithContent.mock.invocationCallOrder[0],
    )
  })

  it('does not open an optimistic note when disk creation fails', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockRejectedValueOnce(new Error('disk full'))
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), { openTabWithContent }))

    act(() => { result.current.handleCreateDocumentImmediate() })
    await waitFor(() => {
      expect(setToastMessage).toHaveBeenCalledWith('Could not create the document. Check the folder and try again.')
    })

    expect(addEntry).not.toHaveBeenCalled()
    expect(openTabWithContent).not.toHaveBeenCalled()
  })

  it('requests editor focus for the new path', async () => {
    const focusEvent = new Promise<CustomEvent>((resolve) => {
      window.addEventListener(
        'ink:focus-editor',
        (event) => { resolve(event as CustomEvent) },
        { once: true },
      )
    })
    const { result } = renderHook(() => useDocumentCreation(makeConfig(), { openTabWithContent }))

    act(() => { result.current.handleCreateDocumentImmediate() })
    const event = await focusEvent

    expect(event.detail.path).toMatch(/\/test\/vault\/untitled-document-\d+\.md$/)
    expect(event.detail.selectTitle).toBe(true)
  })
})


it('reports failed immediate document writes in the current UI language without opening a tab', async () => {
  await loadLocale('zh-CN')
  vi.mocked(isTauri).mockReturnValue(true)
  vi.mocked(invoke).mockRejectedValueOnce(new Error('EACCES'))
  const toast = vi.fn()
  const open = vi.fn()
  const add = vi.fn()
  const { result } = renderHook(() => useDocumentCreation({ locale: 'zh-CN', entries: [], addEntry: add, removeEntry: vi.fn(), setToastMessage: toast, documentRootPath: '/docs' }, { openTabWithContent: open }))
  act(() => { result.current.handleCreateDocumentImmediate() })
  await waitFor(() => expect(toast).toHaveBeenCalledWith('无法创建文档。请检查文件夹后重试。'))
  expect(open).not.toHaveBeenCalled()
  expect(add).not.toHaveBeenCalled()
})
