import { expect, it, vi } from 'vitest'
import { refreshIndividualDocuments } from './individualDocumentRefresh'
import { normalizeFileEntry } from './fileIndexNormalization'

const tab = (path: string, content: string) => ({
  entry: normalizeFileEntry({ path, filename: path.split('/').at(-1) }), content,
})

it('refreshes an explicitly opened file without reading or indexing siblings', async () => {
  const opened = tab('/outside/open.md', 'before')
  const load = vi.fn(async () => ({ ...opened, content: 'external update' }))
  const apply = vi.fn()
  await refreshIndividualDocuments({
    paths: ['/outside/private.md', opened.entry.path], getTabs: () => [opened],
    hasUnsavedChanges: () => false, load, apply,
  })
  expect(load).toHaveBeenCalledExactlyOnceWith(opened)
  expect(apply).toHaveBeenCalledWith(opened, { ...opened, content: 'external update' })
})

it('preserves a dirty buffer without loading a replacement', async () => {
  const opened = tab('/outside/open.md', 'local edit')
  const load = vi.fn()
  const apply = vi.fn()
  await refreshIndividualDocuments({
    paths: [opened.entry.path], getTabs: () => [opened],
    hasUnsavedChanges: () => true, load, apply,
  })
  expect(load).not.toHaveBeenCalled()
  expect(apply).not.toHaveBeenCalled()
})

it.each(['dirty', 'changed', 'closed'])('rejects stale IO after a document becomes %s', async mode => {
  const opened = tab('/outside/open.md', 'before')
  let current = [opened]
  let dirty = false
  const apply = vi.fn()
  await refreshIndividualDocuments({
    paths: [opened.entry.path], getTabs: () => current,
    hasUnsavedChanges: () => dirty, apply,
    load: async () => {
      if (mode === 'dirty') dirty = true
      if (mode === 'changed') current = [{ ...opened, content: 'new local edit' }]
      if (mode === 'closed') current = []
      return { ...opened, content: 'external update' }
    },
  })
  expect(apply).not.toHaveBeenCalled()
})

it('returns disk failures to the watcher and leaves the buffer untouched', async () => {
  const opened = tab('/outside/open.md', 'preserved')
  const apply = vi.fn()
  await expect(refreshIndividualDocuments({
    paths: [opened.entry.path], getTabs: () => [opened], hasUnsavedChanges: () => false,
    load: () => Promise.reject(new Error('disk unavailable')), apply,
  })).rejects.toThrow('disk unavailable')
  expect(apply).not.toHaveBeenCalled()
})
