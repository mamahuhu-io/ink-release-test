import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type { FileEntry } from '../types'
import {
  isDocumentWindow,
  getDocumentWindowParams,
  findDocumentWindowEntry,
  getDocumentWindowPathCandidates,
  isAiWorkspaceWindow,
  rememberAiWorkspaceWindow,
  rememberDocumentWindowParams,
} from './windowMode'

type WindowWithTauriInternals = Window & {
  __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } }
}

const localStorageMock = (() => {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
  }
})()

Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true })

function makeEntry(path: string, title = 'Test Note'): FileEntry {
  return {
    path,
    filename: path.split('/').pop() ?? 'test.md',
    title,
    isA: null,
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: null,
    createdAt: null,
    fileSize: 0,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
  }
}

describe('windowMode', () => {
  let originalSearch: string

  beforeEach(() => {
    originalSearch = window.location.search
    localStorage.clear()
    delete (window as WindowWithTauriInternals).__TAURI_INTERNALS__
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...window.location, search: originalSearch },
    })
    delete (window as WindowWithTauriInternals).__TAURI_INTERNALS__
  })

  function setSearch(search: string) {
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...window.location, search },
    })
  }

  function setCurrentWindowLabel(label: string) {
    (window as WindowWithTauriInternals).__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label } },
    }
  }

  it('rejects legacy note routes', () => {
    setSearch('?window=note&path=/legacy.md&documentRootPath=/docs')
    expect(isDocumentWindow()).toBe(false)
    expect(getDocumentWindowParams()).toBeNull()
  })

  it('rejects legacy note window cache', () => {
    setCurrentWindowLabel('note-old')
    localStorage.setItem('ink:note-window:note-old', JSON.stringify({
      filePath: '/legacy.md', documentRootPath: '/docs', documentTitle: 'Legacy',
    }))
    expect(isDocumentWindow()).toBe(false)
    expect(getDocumentWindowParams()).toBeNull()
  })

  describe('isNoteWindow', () => {
    it('returns false when no query params', () => {
      setSearch('')
      expect(isDocumentWindow()).toBe(false)
    })

    it("returns true when window=document", () => {
      setSearch("?window=document&path=/test.md&documentRootPath=/vault")
      expect(isDocumentWindow()).toBe(true)
    })

    it('returns false for other window values', () => {
      setSearch('?window=main')
      expect(isDocumentWindow()).toBe(false)
    })

    it('returns true when params are stored for the current Tauri window', () => {
      setSearch('')
      setCurrentWindowLabel("document-1")
      rememberDocumentWindowParams("document-1", {
        filePath: '/vault/test.md',
        documentRootPath: '/vault',
        documentTitle: 'Stored Note',
      })

      expect(isDocumentWindow()).toBe(true)
    })
  })

  describe('isAiWorkspaceWindow', () => {
    it('returns true when window=ai-workspace', () => {
      setSearch('?window=ai-workspace')
      expect(isAiWorkspaceWindow()).toBe(true)
    })

    it('returns false for the main app window', () => {
      setSearch('')
      expect(isAiWorkspaceWindow()).toBe(false)
    })

    it('recovers from storage when the Tauri AI window loses query params', () => {
      setSearch('')
      setCurrentWindowLabel('ai-workspace')
      rememberAiWorkspaceWindow()

      expect(isAiWorkspaceWindow()).toBe(true)
    })
  })

  describe('getNoteWindowParams', () => {
    it('returns null when not a note window', () => {
      setSearch('')
      expect(getDocumentWindowParams()).toBeNull()
    })

    it('returns null when path is missing', () => {
      setSearch("?window=document&documentRootPath=/vault")
      expect(getDocumentWindowParams()).toBeNull()
    })

    it('returns null when the document root is missing', () => {
      setSearch("?window=document&path=/test.md")
      expect(getDocumentWindowParams()).toBeNull()
    })

    it('returns params when all are present', () => {
      setSearch("?window=document&path=%2Fvault%2Ftest.md&documentRootPath=%2Fvault&title=My%20Note")
      expect(getDocumentWindowParams()).toEqual({
        filePath: '/vault/test.md',
        documentRootPath: '/vault',
        documentTitle: 'My Note',
      })
    })

    it('defaults title to Untitled', () => {
      setSearch("?window=document&path=/test.md&documentRootPath=/vault")
      const params = getDocumentWindowParams()
      expect(params?.documentTitle).toBe('Untitled')
    })

    it('recovers params from storage when a Tauri note window loses its query params', () => {
      setSearch('')
      setCurrentWindowLabel("document-2")
      rememberDocumentWindowParams("document-2", {
        filePath: '/vault/stored.md',
        documentRootPath: '/vault',
        documentTitle: 'Stored Note',
      })

      expect(getDocumentWindowParams()).toEqual({
        filePath: '/vault/stored.md',
        documentRootPath: '/vault',
        documentTitle: 'Stored Note',
      })
    })

    it('recovers params by query window label when the note route is incomplete', () => {
      setSearch("?window=document&windowLabel=document-3")
      rememberDocumentWindowParams("document-3", {
        filePath: '/vault/fallback.md',
        documentRootPath: '/vault',
        documentTitle: 'Fallback Note',
      })

      expect(getDocumentWindowParams()).toEqual({
        filePath: '/vault/fallback.md',
        documentRootPath: '/vault',
        documentTitle: 'Fallback Note',
      })
    })
  })

  describe('findNoteWindowEntry', () => {
    it('returns direct and root-expanded path candidates', () => {
      expect(getDocumentWindowPathCandidates({
        filePath: 'demo-documents/untitled-note-29.md',
        documentRootPath: '/Volumes/Jupiter/Workspace/laputa-app/demo-documents',
      })).toEqual([
        'demo-documents/untitled-note-29.md',
        '/Volumes/Jupiter/Workspace/laputa-app/demo-documents/untitled-note-29.md',
        'untitled-note-29.md',
      ])
    })

    it('matches an absolute note path against document root-relative entries', () => {
      const entry = makeEntry('demo-documents/untitled-note-29.md')

      expect(findDocumentWindowEntry([entry], {
        filePath: '/Volumes/Jupiter/Workspace/laputa-app/demo-documents/untitled-note-29.md',
        documentRootPath: 'demo-documents',
      })).toBe(entry)
    })

    it('matches a document root-relative note path against absolute entries', () => {
      const entry = makeEntry('/Volumes/Jupiter/Workspace/laputa-app/demo-documents/untitled-note-29.md')

      expect(findDocumentWindowEntry([entry], {
        filePath: 'demo-documents/untitled-note-29.md',
        documentRootPath: '/Volumes/Jupiter/Workspace/laputa-app/demo-documents',
      })).toBe(entry)
    })

    it('returns undefined when the target note is absent', () => {
      const entry = makeEntry('/Volumes/Jupiter/Workspace/laputa-app/demo-documents/other-note.md')

      expect(findDocumentWindowEntry([entry], {
        filePath: '/Volumes/Jupiter/Workspace/laputa-app/demo-documents/untitled-note-29.md',
        documentRootPath: '/Volumes/Jupiter/Workspace/laputa-app/demo-documents',
      })).toBeUndefined()
    })

    it('prefers exact relative-path matches over same-suffix entries', () => {
      const archivedEntry = makeEntry('archive/folder/note.md', 'Archived Note')
      const liveEntry = makeEntry('folder/note.md', 'Live Note')

      expect(findDocumentWindowEntry([archivedEntry, liveEntry], {
        filePath: 'folder/note.md',
        documentRootPath: '/vault',
      })).toBe(liveEntry)
    })
  })
})
