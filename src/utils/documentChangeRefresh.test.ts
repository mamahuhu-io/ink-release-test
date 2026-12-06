import { describe, expect, it, vi } from 'vitest'
import type { FileEntry } from '../types'
import { refreshDocumentChanges } from './documentChangeRefresh'

function makeEntry(path: string, title = 'Test note'): FileEntry {
  return {
    path,
    title,
    filename: path.split('/').pop() ?? 'note.md',
    snippet: '',
    wordCount: 0,
    outgoingLinks: [],
  } as FileEntry
}

function makeOptions(overrides: Partial<Parameters<typeof refreshDocumentChanges>[0]> = {}) {
  const activeEntry = makeEntry('/vault/active.md', 'Active')
  return {
    activeTabPath: activeEntry.path,
    removeActiveDocument: vi.fn(),
    hasUnsavedChanges: vi.fn(() => false),
    reloadFolders: vi.fn(),
    reloadFileIndex: vi.fn().mockResolvedValue([activeEntry]),
    reloadViews: vi.fn(),
    replaceActiveTab: vi.fn().mockResolvedValue(undefined),
    updatedFiles: ['active.md'],
    documentRootPath: '/vault',
    ...overrides,
  }
}

describe('refreshDocumentChanges', () => {
  it('reloads document root-derived data and refreshes the active note when pull updated it', async () => {
    const options = makeOptions()

    const entries = await refreshDocumentChanges(options)

    expect(entries).toHaveLength(1)
    expect(options.reloadFileIndex).toHaveBeenCalledOnce()
    expect(options.reloadFolders).toHaveBeenCalledOnce()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).toHaveBeenCalledWith(entries[0])
  })

  it('refreshes documents without querying retired knowledge views', async () => {
    const options = makeOptions()
    await refreshDocumentChanges(options)
    expect(options.reloadViews).not.toHaveBeenCalled()
  })

  it('keeps the active tab mounted when updates do not include the active note', async () => {
    const options = makeOptions({ updatedFiles: ['project/plan.md'] })

    await refreshDocumentChanges(options)

    expect(options.reloadFileIndex).toHaveBeenCalledOnce()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
  })

  it('keeps the active tab mounted for full watcher refreshes with unknown changed files', async () => {
    const options = makeOptions({ updatedFiles: [] })

    await refreshDocumentChanges(options)

    expect(options.reloadFileIndex).toHaveBeenCalledOnce()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
  })

  it('matches macOS /tmp and /private/tmp aliases when reloading the active tab entry', async () => {
    const activeEntry = makeEntry('/private/tmp/ink/active.md', 'Active')
    const options = makeOptions({
      activeTabPath: activeEntry.path,
      reloadFileIndex: vi.fn().mockResolvedValue([activeEntry]),
      documentRootPath: '/tmp/ink',
    })

    await refreshDocumentChanges(options)

    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).toHaveBeenCalledWith(activeEntry)
  })

  it('skips tab replacement when the active note has unsaved edits', async () => {
    const options = makeOptions({
      hasUnsavedChanges: vi.fn((path: string) => path === '/vault/active.md'),
    })

    await refreshDocumentChanges(options)

    expect(options.replaceActiveTab).not.toHaveBeenCalled()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
  })

  it('refreshes the clean active tab even when focused after an external watcher update changed that note', async () => {
    const options = makeOptions()

    await refreshDocumentChanges(options)

    expect(options.reloadFileIndex).toHaveBeenCalledOnce()
    expect(options.reloadFolders).toHaveBeenCalledOnce()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).toHaveBeenCalledWith(makeEntry('/vault/active.md', 'Active'))
  })

  it('keeps the active tab mounted when its current content already matches disk', async () => {
    const isActiveTabContentCurrent = vi.fn().mockResolvedValue(true)
    const options = makeOptions({ isActiveTabContentCurrent })

    await refreshDocumentChanges(options)

    expect(isActiveTabContentCurrent).toHaveBeenCalledWith('/vault/active.md')
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
  })

  it('refocuses the editor after refreshing a focused clean active tab', async () => {
    const shouldRefocusActiveEditor = vi.fn(() => true)
    const refocusActiveEditor = vi.fn()
    const options = makeOptions({
      shouldRefocusActiveEditor,
      refocusActiveEditor,
    })

    await refreshDocumentChanges(options)

    expect(shouldRefocusActiveEditor).toHaveBeenCalledOnce()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).toHaveBeenCalledWith(makeEntry('/vault/active.md', 'Active'))
    expect(refocusActiveEditor).toHaveBeenCalledWith('/vault/active.md')
  })

  it('keeps the active tab mounted when the active note was not changed', async () => {
    const options = makeOptions({ updatedFiles: ['other.md'] })

    await refreshDocumentChanges(options)

    expect(options.replaceActiveTab).not.toHaveBeenCalled()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
  })

  it('retargets a focused active tab when the active note was moved externally', async () => {
    const movedEntry = makeEntry('/vault/projects/active.md', 'Active')
    const options = makeOptions({
      activeTabPath: '/vault/active.md',
      reloadFileIndex: vi.fn().mockResolvedValue([movedEntry]),
      updatedFiles: ['active.md', 'projects/active.md'],
    })

    await refreshDocumentChanges(options)

    expect(options.removeActiveDocument).toHaveBeenCalledOnce()
    expect(options.replaceActiveTab).toHaveBeenCalledWith(movedEntry)
  })

  it('skips stale tab replacement when the active note changes during reload', async () => {
    let resolveReload!: (entries: FileEntry[]) => void
    let currentActivePath: string | null = '/vault/active.md'
    const options = makeOptions({
      getActiveTabPath: () => currentActivePath,
      reloadFileIndex: vi.fn(() => new Promise<FileEntry[]>((resolve) => {
        resolveReload = resolve
      })),
    })

    const refresh = refreshDocumentChanges(options)
    await Promise.resolve()

    currentActivePath = '/vault/other.md'
    resolveReload([makeEntry('/vault/active.md', 'Active'), makeEntry('/vault/other.md', 'Other')])
    await refresh

    expect(options.replaceActiveTab).not.toHaveBeenCalled()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
  })

  it('closes the tab when the pulled note disappeared from the reloaded document root', async () => {
    const options = makeOptions({
      reloadFileIndex: vi.fn().mockResolvedValue([makeEntry('/vault/other.md', 'Other')]),
    })

    await refreshDocumentChanges(options)

    expect(options.replaceActiveTab).not.toHaveBeenCalled()
    expect(options.removeActiveDocument).toHaveBeenCalledOnce()
  })

  it('does not reopen a tab closed while the index reload is pending', async () => {
    let finishReload!: (entries: FileEntry[]) => void
    let activePath: string | null = '/vault/active.md'
    const options = makeOptions({
      getActiveTabPath: () => activePath,
      reloadFileIndex: vi.fn(() => new Promise<FileEntry[]>(resolve => { finishReload = resolve })),
    })
    const refresh = refreshDocumentChanges(options)
    activePath = null
    finishReload([makeEntry('/vault/active.md')])
    await refresh
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
  })

  it.each(['closed', 'switched', 'edited'] as const)(
    'does not replace the active document when it is %s during the disk comparison',
    async change => {
      let finishComparison!: (current: boolean) => void
      let comparisonStarted!: () => void
      const comparing = new Promise<void>(resolve => { comparisonStarted = resolve })
      let activePath: string | null = '/vault/active.md'
      let dirty = false
      const options = makeOptions({
        getActiveTabPath: () => activePath,
        hasUnsavedChanges: () => dirty,
        isActiveTabContentCurrent: () => new Promise<boolean>(resolve => {
          finishComparison = resolve
          comparisonStarted()
        }),
      })
      const refresh = refreshDocumentChanges(options)
      await comparing
      if (change === 'closed') activePath = null
      if (change === 'switched') activePath = '/vault/other.md'
      if (change === 'edited') dirty = true
      finishComparison(false)
      await refresh
      expect(options.replaceActiveTab).not.toHaveBeenCalled()
      expect(options.removeActiveDocument).not.toHaveBeenCalled()
    },
  )


  it('keeps an external document open when a root index does not contain it', async () => {
    const options = makeOptions({
      activeTabPath: '/other/report.md',
      updatedFiles: [],
    })
    await refreshDocumentChanges(options)
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
  })

  it('does not infer a move from an unrelated change to a same-named file', async () => {
    const options = makeOptions({
      activeTabPath: '/other/active.md',
      updatedFiles: ['active.md'],
    })
    await refreshDocumentChanges(options)
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
    expect(options.replaceActiveTab).not.toHaveBeenCalled()
  })

})


describe('native absolute changed paths', () => {
  it.each([
    ['C:/documents', 'C:/documents/active.md', 'C:/documents/active.md'],
    ['C:/documents', 'C:/documents/active.md', String.raw`C:\documents\active.md`],
    ['C:/documents', 'C:/documents/active.md', String.raw`\\?\C:\documents\active.md`],
    ['//server/share', '//server/share/active.md', String.raw`\\server\share\active.md`],
  ])('refreshes %s from native change %s (%s)', async (root, activePath, changedPath) => {
    const entry = makeEntry(activePath)
    const options = makeOptions({
      documentRootPath: root, activeTabPath: activePath, updatedFiles: [changedPath],
      reloadFileIndex: vi.fn().mockResolvedValue([entry]),
    })
    await refreshDocumentChanges(options)
    expect(options.replaceActiveTab).toHaveBeenCalledExactlyOnceWith(entry)
    expect(options.removeActiveDocument).not.toHaveBeenCalled()
  })
})
