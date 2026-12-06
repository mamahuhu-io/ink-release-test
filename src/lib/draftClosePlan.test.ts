import { describe, expect, it, vi } from 'vitest'
import { prepareDraftClose, commitDraftClose } from './draftClosePlan'
import type { OpenDocument } from '../models/openDocument'

function setup(content = 'keep me') {
  const documents = new Map<string, OpenDocument>([['one', { id: 'one', kind: 'draft', content, revision: 1, backedUpRevision: 1 }], ['two', { id: 'two', kind: 'draft', content: 'other', revision: 1, backedUpRevision: 1 }]])
  const operations = { capture: (id: string) => documents.get(id), choose: vi.fn().mockResolvedValue('discard'), save: vi.fn(), discard: vi.fn(), closeFile: vi.fn() }
  return { documents, operations }
}
describe('draft close decisions', () => {
  it('does not discard an earlier draft when a later decision cancels', async () => {
    const { operations } = setup(); operations.choose.mockResolvedValueOnce('discard').mockResolvedValueOnce('cancel')
    expect(await prepareDraftClose(['one', 'two'], operations)).toBeNull()
    expect(operations.discard).not.toHaveBeenCalled()
  })
  it('treats cancellation of the save picker as cancellation of closing', async () => {
    const { operations } = setup(); operations.choose.mockResolvedValue('save')
    expect(await prepareDraftClose(['one'], operations)).toBeNull()
    expect(operations.save).toHaveBeenCalledWith('one')
    expect(operations.discard).not.toHaveBeenCalled()
  })
  it('skips prompts for empty drafts and persists discard only at commit', async () => {
    const { operations } = setup('  \n')
    const plan = await prepareDraftClose(['one'], operations)
    expect(operations.choose).not.toHaveBeenCalled()
    expect(operations.discard).not.toHaveBeenCalled()
    await commitDraftClose(plan ?? [], operations)
    expect(operations.discard).toHaveBeenCalledWith('one')
  })
  it('prompts for an image-only draft and refuses to discard newer input', async () => {
    const { operations, documents } = setup('![image](asset://owned)')
    const plan = await prepareDraftClose(['one'], operations)
    expect(operations.choose).toHaveBeenCalledTimes(1)
    const current = documents.get('one')
    if (!current) throw new Error('Missing test draft')
    documents.set('one', { ...current, revision: 2, content: 'newer' })
    await expect(commitDraftClose(plan ?? [], operations)).rejects.toThrow('DRAFT_CLOSE_CHANGED')
    expect(operations.discard).not.toHaveBeenCalled()
  })
  it('retains drafts when a save fails', async () => {
    const { operations } = setup(); operations.choose.mockResolvedValue('save'); operations.save.mockRejectedValue(new Error('disk full'))
    await expect(prepareDraftClose(['one'], operations)).rejects.toThrow('disk full')
    expect(operations.discard).not.toHaveBeenCalled()
  })
  it('normalizes native string failures while retaining the failed draft', async () => {
    const { operations } = setup()
    const plan = await prepareDraftClose(['one'], operations)
    operations.discard.mockRejectedValueOnce('native-marker-failed')
    await expect(commitDraftClose(plan ?? [], operations)).rejects.toThrow('native-marker-failed')
  })

})
