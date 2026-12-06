import { describe, expect, it } from 'vitest'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'
import { acknowledgeDraftBackup, bindDraftToFile, createDraftDocument, editOpenDocument, restoreDraftDocument } from './openDocument'

const makeEntry = (overrides = {}) => normalizeFileEntry({ path: '/documents/ideas.md', filename: 'ideas.md', ...overrides })

describe('pathless document identity', () => {
  it('creates independent drafts without pretending they have a file path', () => {
    const first = createDraftDocument()
    const second = createDraftDocument()
    expect(first.id).not.toBe(second.id)
    expect(first).toMatchObject({ kind: 'draft', content: '', revision: 0, backedUpRevision: null })
    expect(first).not.toHaveProperty('entry')
    expect(first).not.toHaveProperty('path')
  })

  it('keeps suggested destinations separate from file identity', () => {
    const draft = createDraftDocument({ suggestedName: 'Ideas', suggestedDirectory: '/documents' })
    expect(draft.kind).toBe('draft')
    expect(draft.suggestedDirectory).toBe('/documents')
    expect(draft).not.toHaveProperty('entry')
  })

  it('does not let an older backup acknowledgement erase newer edits', () => {
    const edited = editOpenDocument(createDraftDocument(), 'first')
    const newer = editOpenDocument(edited, 'second')
    const backedUp = acknowledgeDraftBackup(newer, edited.revision)
    expect(backedUp).toMatchObject({ content: 'second', revision: 2, backedUpRevision: 1 })
    expect(acknowledgeDraftBackup(backedUp, 0)).toEqual(backedUp)
  })

  it('binds a saved snapshot without losing the identity or edits made during saving', () => {
    const draft = editOpenDocument(editOpenDocument(createDraftDocument(), 'saved'), 'newer')
    const file = bindDraftToFile(draft, makeEntry({ path: '/documents/ideas.md' }), 1)
    expect(file).toMatchObject({ kind: 'file', id: draft.id, content: 'newer', revision: 2, persistedRevision: 1 })
    expect(editOpenDocument(file, 'third').entry.path).toBe('/documents/ideas.md')
  })

  it('rejects impossible revision acknowledgements', () => {
    const draft = createDraftDocument()
    expect(() => acknowledgeDraftBackup(draft, 1)).toThrow()
    expect(() => bindDraftToFile(draft, makeEntry(), -1)).toThrow()
    expect(() => bindDraftToFile(draft, makeEntry(), Number.NaN)).toThrow()
  })

  it('does not create a new revision for unchanged content', () => {
    const draft = createDraftDocument()
    expect(editOpenDocument(draft, '')).toBe(draft)
  })

  it('restores a persisted draft with the same identity and backup revision', () => {
    const draft = createDraftDocument()
    const restored = restoreDraftDocument({ id: draft.id, revision: 4, source: {
      content: 'recovered', suggestedName: 'Ideas', suggestedDirectory: null,
    } })
    expect(restored).toMatchObject({ kind: 'draft', id: draft.id, revision: 4, content: 'recovered', backedUpRevision: 4 })
    expect(restored.suggestedDirectory).toBeUndefined()
    expect(restored).not.toHaveProperty('entry')
  })

  it('rejects a path or unsafe revision masquerading as a recovered document identity', () => {
    const source = { content: '', suggestedName: null, suggestedDirectory: null }
    expect(() => restoreDraftDocument({ id: '../document.md', revision: 0, source })).toThrow()
    expect(() => restoreDraftDocument({ id: createDraftDocument().id, revision: 0.5, source })).toThrow()
    expect(() => editOpenDocument({ ...createDraftDocument(), revision: Number.MAX_SAFE_INTEGER }, 'edit')).toThrow()
  })
})
