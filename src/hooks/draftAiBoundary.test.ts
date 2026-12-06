import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useDraftDocumentActions } from './useDraftDocumentActions'
import { useAiWorkspacePublishedContext } from './useAiWorkspacePublishedContext'
import { DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY } from '../utils/allDocumentsFileVisibility'
import type { useDocumentActions } from './useDocumentActions'
import type { DraftWorkspace } from './useDraftWorkspace'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
const publish = vi.hoisted(() => vi.fn())
vi.mock('../lib/aiWorkspaceWindowSharedContext', () => ({ publishAiWorkspaceWindowSharedContext: publish }))

it('does not publish draft source, identity or suggested directories as AI file context', () => {
  const entry = normalizeFileEntry({ path: '/docs/background.md', filename: 'background.md' })
  const files = { activeTabPath: entry.path, tabs: [{ entry, content: '# Background' }] } as Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  const drafts = { active: { kind: 'draft', id: 'private-draft-id', content: 'private draft text', suggestedDirectory: '/private/ungranted' } } as unknown as DraftWorkspace
  renderHook(() => {
    const actions = useDraftDocumentActions(files, drafts)
    return useAiWorkspacePublishedContext({ activeTab: actions.tabs.find(tab => tab.entry.path === actions.activeTabPath) ?? null, allDocumentsFileVisibility: DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY, context: { documentRootPath: '/docs' }, effectiveSelection: { kind: 'filter', filter: 'all' }, entries: [entry], tabs: actions.tabs })
  })
  expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ activeEntry: null, activeDocumentContent: null, openTabs: [entry] }))
  const serialized = JSON.stringify(publish.mock.calls)
  for (const privateValue of ['private-draft-id', 'private draft text', '/private/ungranted']) expect(serialized).not.toContain(privateValue)
})
