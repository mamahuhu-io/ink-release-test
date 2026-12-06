import { expect, it } from 'vitest'
import { documentEditorEntries } from './documentEditorEntries'
import { normalizeFileEntry } from './fileIndexNormalization'

const entry = (path: string) => normalizeFileEntry({ path, filename: path.split('/').at(-1) })

it('keeps authorized external documents editable after a selected-directory refresh', () => {
  const external = entry('/outside/renamed.md')
  const indexed = entry('/docs/a.md')
  expect(documentEditorEntries([indexed], [{ entry: external }], ['/outside/renamed.md'], ['/docs']))
    .toEqual([indexed, external])
})

it('does not turn a deleted indexed file or unauthorized preview into an editable document', () => {
  const deleted = entry('/docs/deleted.md')
  const preview = entry('/private/preview.md')
  expect(documentEditorEntries([], [{ entry: deleted }, { entry: preview }], ['/docs/deleted.md'], ['/docs']))
    .toEqual([])
})
