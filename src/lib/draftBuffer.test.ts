import { describe, expect, it } from 'vitest'
import { DraftBuffer } from './draftBuffer'
import type { StoredDraftSnapshot } from '../models/openDocument'

const snapshot = (revision = 0): StoredDraftSnapshot => ({ id: crypto.randomUUID(), revision, source: { content: '', suggestedName: null, suggestedDirectory: null } })

describe('draft backup coordination', () => {
  it('does not acknowledge edits made while a previous snapshot is being written', async () => {
    const buffer = new DraftBuffer(snapshot())
    buffer.edit('first')
    let complete!: (value: StoredDraftSnapshot) => void
    const pending = buffer.flush((expected, source) => new Promise(resolve => {
      complete = () => resolve({ id: buffer.document.id, revision: expected + 1, source })
    }))
    buffer.edit('newer')
    complete(snapshot(1))
    await pending
    expect(buffer.document.content).toBe('newer')
    expect(buffer.pending).toBe(true)
    const revisions: number[] = []
    await buffer.flush(async (expected, source) => {
      revisions.push(expected)
      return { id: buffer.document.id, revision: expected + 1, source }
    })
    expect(revisions).toEqual([1])
    expect(buffer.pending).toBe(false)
  })

  it('retains pending content and the expected backing revision after a failed write', async () => {
    const buffer = new DraftBuffer(snapshot())
    buffer.edit('recoverable')
    await expect(buffer.flush(async () => { throw new Error('storage unavailable') })).rejects.toThrow()
    expect(buffer.document.content).toBe('recoverable')
    expect(buffer.pending).toBe(true)
    await buffer.flush(async (expected, source) => {
      expect(expected).toBe(0)
      return { id: buffer.document.id, revision: 1, source }
    })
    expect(buffer.pending).toBe(false)
  })
})
