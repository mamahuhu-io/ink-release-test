import { describe, it, expect, vi } from 'vitest'
import { createDocumentStatusResolver, resolveHeaderTitle, routeDocumentClick } from './documentListUtils'

function makeEntry(path = '/test.md') {
  return {
    path, filename: 'test.md', title: 'Test', isA: null,
    aliases: [], belongsTo: [], relatedTo: [], status: null,
    archived: false,
    modifiedAt: null, createdAt: null, fileSize: 0,
    snippet: '', wordCount: 0, relationships: {},
    icon: null, color: null, order: null, sidebarLabel: null,
    template: null, sort: null, view: null, visible: null,
    outgoingLinks: [], properties: {},
  }
}

function makeActions() {
  return {
    onReplace: vi.fn(),
    onModifiedOpen: vi.fn(),
    onOpenInNewWindow: vi.fn(),
    multiSelect: {
      selectRange: vi.fn(),
      clear: vi.fn(),
      setAnchor: vi.fn(),
    },
  }
}

function makeMouseEvent(overrides = {}) {
  return { metaKey: false, ctrlKey: false, shiftKey: false, ...overrides }
}

function makeStatusResolver(activeStatus, modifiedFiles) {
  return createDocumentStatusResolver(
    () => activeStatus,
    modifiedFiles,
    new Set(modifiedFiles.map((file) => file.path)),
  )
}

describe('resolveHeaderTitle', () => {
  it('uses the current History name', () => {
    expect(resolveHeaderTitle({ kind: 'filter', filter: 'pulse' })).toBe('History')
  })

  it('localizes current built-in document list titles', () => {
    expect(resolveHeaderTitle({ kind: 'filter', filter: 'changes' }, 'zh-CN')).toBe('更改')
  })

  it('preserves a user folder label', () => {
    expect(resolveHeaderTitle({ kind: 'folder', path: '客户' })).toBe('客户')
  })
})

describe('routeNoteClick', () => {
  it('plain click replaces active tab', () => {
    const entry = makeEntry()
    const actions = makeActions()
    routeDocumentClick(entry, makeMouseEvent(), actions)
    expect(actions.onReplace).toHaveBeenCalledWith(entry)
    expect(actions.multiSelect.clear).toHaveBeenCalled()
    expect(actions.multiSelect.setAnchor).toHaveBeenCalledWith(entry.path)
  })

  it('Cmd+click opens the document with the modifier handler', () => {
    const entry = makeEntry()
    const actions = makeActions()
    routeDocumentClick(entry, makeMouseEvent({ metaKey: true }), actions)
    expect(actions.onModifiedOpen).toHaveBeenCalledWith(entry)
    expect(actions.multiSelect.clear).toHaveBeenCalled()
    expect(actions.onReplace).not.toHaveBeenCalled()
  })

  it('Shift+click selects range', () => {
    const entry = makeEntry()
    const actions = makeActions()
    routeDocumentClick(entry, makeMouseEvent({ shiftKey: true }), actions)
    expect(actions.multiSelect.selectRange).toHaveBeenCalledWith(entry.path)
  })

  it('Cmd+Shift+click opens in new window', () => {
    const entry = makeEntry()
    const actions = makeActions()
    routeDocumentClick(entry, makeMouseEvent({ metaKey: true, shiftKey: true }), actions)
    expect(actions.onOpenInNewWindow).toHaveBeenCalledWith(entry)
    expect(actions.onReplace).not.toHaveBeenCalled()
    expect(actions.onModifiedOpen).not.toHaveBeenCalled()
  })

  it('Cmd+Shift+click is a no-op when handler is undefined', () => {
    const entry = makeEntry()
    const actions = makeActions()
    actions.onOpenInNewWindow = undefined
    routeDocumentClick(entry, makeMouseEvent({ metaKey: true, shiftKey: true }), actions)
    expect(actions.onReplace).not.toHaveBeenCalled()
    expect(actions.onModifiedOpen).not.toHaveBeenCalled()
  })
})

describe('createNoteStatusResolver', () => {
  it('keeps transient note status ahead of repository status', () => {
    const modifiedFiles = [{
      path: '/vault/note.md',
      relativePath: 'note.md',
      status: 'modified',
    }]
    const resolver = makeStatusResolver('unsaved', modifiedFiles)

    expect(resolver('/vault/note.md')).toBe('unsaved')
  })

  it('uses modified files when active-document-root status says the note is clean', () => {
    const modifiedFiles = [{
      path: '/other-vault/note.md',
      relativePath: 'note.md',
      status: 'untracked',
      documentRootPath: '/other-vault',
    }]
    const resolver = makeStatusResolver('clean', modifiedFiles)

    expect(resolver('/other-vault/note.md')).toBe('new')
  })
})
