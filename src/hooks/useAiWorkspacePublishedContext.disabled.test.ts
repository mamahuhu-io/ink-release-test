import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAiWorkspacePublishedContext } from './useAiWorkspacePublishedContext'
import { publishAiWorkspaceWindowSharedContext } from '../lib/aiWorkspaceWindowSharedContext'
import { makeEntry } from '../test-utils/documentListTestUtils'

vi.mock('../lib/aiWorkspaceWindowSharedContext', () => ({ publishAiWorkspaceWindowSharedContext: vi.fn() }))

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

it('does not publish document data while AI is disabled and resumes when enabled', () => {
  const { result, rerender } = renderHook(({ enabled }) => useAiWorkspacePublishedContext({
    enabled, activeTab: null, allDocumentsFileVisibility: { pdfs: true, images: true, unsupported: true },
    context: { documentRootPath: '/docs', documentRootPaths: ['/docs'] },
    effectiveSelection: { kind: 'filter', filter: 'all' }, entries: [], tabs: [], views: [],
  }), { initialProps: { enabled: false } })
  expect(publishAiWorkspaceWindowSharedContext).not.toHaveBeenCalled()
  expect(result.current.documentList).toEqual([])
  rerender({ enabled: true })
  expect(publishAiWorkspaceWindowSharedContext).toHaveBeenCalledOnce()
})

it('publishes ordinary document context without the retired Inbox workflow', () => {
  const entry = makeEntry({ path: '/docs/sample.md', title: 'Sample', isA: null })
  const { result } = renderHook(() => useAiWorkspacePublishedContext({
    enabled: true, activeTab: null, allDocumentsFileVisibility: { pdfs: true, images: true, unsupported: true },
    context: { documentRootPath: '/docs', documentRootPaths: ['/docs'] },
    effectiveSelection: { kind: 'filter', filter: 'all' }, entries: [entry], tabs: [], views: [],
  }))
  expect(result.current.documentList).toEqual([{ path: entry.path, title: entry.title, type: 'Note' }])
  expect(publishAiWorkspaceWindowSharedContext).toHaveBeenLastCalledWith(expect.objectContaining({
    documentRootPath: '/docs', documentRootPaths: ['/docs'], entries: [entry],
    documentList: [{ path: entry.path, title: entry.title, type: 'Note' }],
    activeEntry: null, activeDocumentContent: null, openTabs: [], documentListFilter: { type: null, query: '' },
  }))
})
