import { describe, expect, it } from 'vitest'
import { DraftBuffer } from './draftBuffer'
import type { FileEntry } from '../types'

const entry = { path: '/docs/saved.md', filename: 'saved.md' } as FileEntry

describe('first-save binding', () => {
  it('keeps identity and edits made while the captured revision is saved', () => {
    const id = crypto.randomUUID()
    const buffer = new DraftBuffer({ id, revision: 0, source: { content: '', suggestedName: null, suggestedDirectory: null } })
    buffer.edit('captured')
    const captured = buffer.document.revision
    buffer.edit('newer')
    buffer.bind(entry, captured, 1, [])
    expect(buffer.document.id).toBe(id)
    expect(buffer.document.kind).toBe('file')
    expect(buffer.document.content).toBe('newer')
    expect(buffer.pending).toBe(true)
  })
})
