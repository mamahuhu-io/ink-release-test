import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useDocumentCreation } from './useDocumentCreation'
import { makeCreationEntry } from '../test-utils/documentEntryFixtures'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue(undefined) }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  addMockEntry: vi.fn(),
  mockInvoke: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => vi.clearAllMocks())

it.each(['named', 'immediate', 'wikilink'] as const)(
  'creates a plain %s document without inheriting knowledge-type defaults',
  async (method) => {
    const addEntry = vi.fn()
    const openTabWithContent = vi.fn()
    const typeEntry = makeCreationEntry({
      path: '/docs/note.md', isA: 'Type', title: 'Note',
      template: 'Old knowledge template',
      properties: { owner: 'Legacy owner' },
      relationships: { project: ['[[Legacy project]]'] },
    })
    const { result } = renderHook(() => useDocumentCreation({
      entries: [typeEntry], documentRootPath: '/docs',
      addEntry, removeEntry: vi.fn(), setToastMessage: vi.fn(),
    }, { openTabWithContent }))

    await act(async () => {
      if (method === 'immediate') await result.current.handleCreateDocumentImmediate()
      else if (method === 'wikilink') await result.current.handleCreateDocumentFromWikilink('Draft')
      else await result.current.handleCreateDocument('Draft')
    })

    expect(addEntry).toHaveBeenCalledOnce()
    expect(addEntry).toHaveBeenCalledWith(expect.objectContaining({
      isA: 'Note', properties: {}, relationships: {},
      workspace: expect.objectContaining({ path: '/docs' }),
    }))
    expect(openTabWithContent).toHaveBeenCalledWith(
      expect.objectContaining({ isA: 'Note' }), method === 'immediate' ? '' : '# Draft\n',
    )
    expect(typeEntry.properties).toEqual({ owner: 'Legacy owner' })
    expect(typeEntry.template).toBe('Old knowledge template')
  },
)
