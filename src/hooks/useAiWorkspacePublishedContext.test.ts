import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY } from '../utils/allDocumentsFileVisibility'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { useAiWorkspacePublishedContext } from './useAiWorkspacePublishedContext'

const publish = vi.hoisted(() => vi.fn())
vi.mock('../lib/aiWorkspaceWindowSharedContext', () => ({ publishAiWorkspaceWindowSharedContext: publish }))

beforeEach(() => publish.mockClear())

const entries = [
  normalizeFileEntry({ path: '/docs/projects/report.md', title: 'Report', properties: { owner: 'Team' } }),
  normalizeFileEntry({ path: '/docs/other.md', title: 'Other' }),
]
const options = {
  activeTab: null, allDocumentsFileVisibility: DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY,
  context: { documentRootPath: '/docs' }, effectiveSelection: { kind: 'folder', path: 'projects', rootPath: '/docs' } as const,
  entries, tabs: [],
}

it('publishes the current folder list without a knowledge-type selection', () => {
  const { result } = renderHook(() => useAiWorkspacePublishedContext(options))
  expect(result.current.documentList.map((entry) => entry.path)).toEqual(['/docs/projects/report.md'])
  expect(result.current.documentListFilter).toEqual({ type: null, query: '' })
  expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ documentList: result.current.documentList }))
  expect(entries[0].properties).toEqual({ owner: 'Team' })
})

it('publishes no document context when AI is disabled', () => {
  const { result } = renderHook(() => useAiWorkspacePublishedContext({ ...options, enabled: false }))
  expect(result.current.documentList).toEqual([])
  expect(publish).not.toHaveBeenCalled()
})
