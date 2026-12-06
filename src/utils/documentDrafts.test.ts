import { beforeEach, expect, it, vi } from 'vitest'
import { acknowledgeDocumentDraft, listDocumentDrafts, recoverDocumentDraft, saveDocumentDraft } from './documentDrafts'

beforeEach(() => localStorage.clear())

it('keeps the latest draft when an older asynchronous save completes', () => {
  saveDocumentDraft('/docs/a.md', 'first')
  saveDocumentDraft('/docs/a.md', 'second')
  acknowledgeDocumentDraft('/docs/a.md', 'first')
  expect(listDocumentDrafts(['/docs'])[0].content).toBe('second')
  acknowledgeDocumentDraft('/docs/a.md', 'second')
  expect(listDocumentDrafts(['/docs'])).toEqual([])
})

it('isolates recovery by folder and ignores corrupt records', () => {
  saveDocumentDraft('/docs/a.md', 'private draft')
  saveDocumentDraft('/docs-other/a.md', 'unrelated')
  localStorage.setItem('markdown-editor:draft:invalid', '{broken')
  expect(listDocumentDrafts(['/docs']).map(draft => draft.path)).toEqual(['/docs/a.md'])
})

it('creates a separate recovery file and removes the draft only after a successful write', async () => {
  saveDocumentDraft('/docs/a.md', 'recovered contents')
  const draft = listDocumentDrafts(['/docs'])[0]
  const create = vi.fn().mockRejectedValueOnce(new Error('Disk full')).mockResolvedValue(undefined)
  await expect(recoverDocumentDraft(draft, create)).rejects.toThrow('Disk full')
  expect(listDocumentDrafts(['/docs'])).toHaveLength(1)
  const path = await recoverDocumentDraft(draft, create)
  expect(path).not.toBe(draft.path)
  expect(path).toMatch(/^\/docs\/a-recovered-.*\.md$/)
  expect(create).toHaveBeenLastCalledWith(path, draft.content)
  expect(listDocumentDrafts(['/docs'])).toEqual([])
})

it('offers only explicitly opened standalone drafts without disclosing sibling drafts', () => {
  saveDocumentDraft('/outside/chosen.md', 'chosen draft')
  saveDocumentDraft('/outside/private.md', 'private draft')
  expect(listDocumentDrafts([], ['/outside/chosen.md']).map(draft => draft.path)).toEqual(['/outside/chosen.md'])
  expect(listDocumentDrafts([])).toEqual([])
})

it('keeps a Windows parent directory containing dots unchanged during recovery', async () => {
  const draft = { path: 'C:\\folder.with.dot\\README', content: 'recover me', updatedAt: 1 }
  const create = vi.fn(async () => {})
  const recovered = await recoverDocumentDraft(draft, create)
  expect(recovered.startsWith(`${draft.path}-recovered-`)).toBe(true)
  expect(create).toHaveBeenCalledWith(recovered, draft.content)
})
