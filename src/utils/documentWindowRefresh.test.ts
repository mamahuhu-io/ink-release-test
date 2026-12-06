import { describe, expect, it, vi } from 'vitest'
import type { FileEntry } from '../types'
import { refreshDocumentWindowChanges } from './documentWindowRefresh'

function makeEntry(path: string, title: string): FileEntry {
  return {
    path,
    title,
    filename: path.split('/').pop() ?? 'note.md',
    snippet: '',
    wordCount: 0,
    outgoingLinks: [],
  } as FileEntry
}

describe('refreshDocumentWindowChanges', () => {
  it('updates a changed sibling entry without reloading the graph or remounting the active editor', async () => {
    const activeEntry = makeEntry('/vault/active.md', 'Active')
    const changedEntry = makeEntry('/vault/other.md', 'Other updated')
    const applyEntry = vi.fn()
    const removeActiveDocument = vi.fn()
    const refreshFullIndex = vi.fn().mockResolvedValue([])
    const replaceActiveTab = vi.fn().mockResolvedValue(undefined)

    const entries = await refreshDocumentWindowChanges({
      activeTabPath: activeEntry.path,
      applyEntry,
      removeActiveDocument,
      currentEntries: [activeEntry, makeEntry(changedEntry.path, 'Other')],
      getActiveTabPath: () => activeEntry.path,
      hasUnsavedChanges: () => false,
      isActiveTabContentCurrent: vi.fn().mockResolvedValue(false),
      paths: [changedEntry.path],
      refreshFullIndex,
      reloadEntry: vi.fn().mockResolvedValue(changedEntry),
      replaceActiveTab,
      documentRootPath: '/vault',
    })

    expect(entries).toEqual([activeEntry, changedEntry])
    expect(applyEntry).toHaveBeenCalledWith(changedEntry)
    expect(refreshFullIndex).not.toHaveBeenCalled()
    expect(removeActiveDocument).not.toHaveBeenCalled()
    expect(replaceActiveTab).not.toHaveBeenCalled()
  })

  it('falls back to the full reconciler when a changed path cannot be reloaded', async () => {
    const refreshFullIndex = vi.fn().mockResolvedValue([makeEntry('/vault/active.md', 'Active')])

    const entries = await refreshDocumentWindowChanges({
      activeTabPath: '/vault/active.md',
      applyEntry: vi.fn(),
      removeActiveDocument: vi.fn(),
      currentEntries: [makeEntry('/vault/active.md', 'Active')],
      hasUnsavedChanges: () => false,
      paths: ['/vault/deleted.md'],
      refreshFullIndex,
      reloadEntry: vi.fn().mockRejectedValue(new Error('missing')),
      replaceActiveTab: vi.fn().mockResolvedValue(undefined),
      documentRootPath: '/vault',
    })

    expect(refreshFullIndex).toHaveBeenCalledWith(['/vault/deleted.md'])
    expect(entries).toEqual([makeEntry('/vault/active.md', 'Active')])
  })
})
