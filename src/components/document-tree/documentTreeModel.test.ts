import { describe, expect, it } from 'vitest'
import { normalizeFileEntry } from '../../utils/fileIndexNormalization'
import { buildDocumentTree, documentAncestors, relativeDocumentPath, searchDocumentRows, visibleDocumentRows } from './documentTreeModel'

const entry = (path: string) => normalizeFileEntry({ path, filename: path.replace(/\\/g, '/').split('/').pop() ?? '' })

describe('document filesystem tree', () => {
  it('retains empty directories and all indexed files including ancestors absent from the folder API', () => {
    const tree = buildDocumentTree([entry('/docs/type/note.md'), entry('/docs/projects/specs/design.md')], [{ name: 'empty', path: 'empty', children: [] }], '/docs')
    const rows = visibleDocumentRows(tree, new Set(['', 'projects', 'projects/specs', 'type']))
    expect(rows.map(row => row.path)).toEqual(['', 'empty', 'projects', 'projects/specs', 'projects/specs/design.md', 'type', 'type/note.md'])
  })

  it('normalizes Windows roots and excludes prefix siblings and foreign roots', () => {
    expect(relativeDocumentPath('C:\\docs\\nested\\note.md', 'C:\\docs\\')).toBe('nested/note.md')
    expect(relativeDocumentPath('/docs-other/note.md', '/docs')).toBeNull()
    const tree = buildDocumentTree([entry('C:\\docs\\nested\\note.md')], [{ name: 'foreign', path: '', rootPath: 'C:\\other', children: [] }], 'C:\\docs')
    expect(visibleDocumentRows(tree, new Set(['', 'nested'])).map(row => row.path)).toEqual(['', 'nested', 'nested/note.md'])
  })

  it('searches by filename with trimmed case-insensitive queries and distinct relative paths', () => {
    const rows = searchDocumentRows([entry('/docs/a/Design.md'), entry('/docs/b/design.md'), entry('/docs-other/design.md')], '/docs', ' DESIGN ')
    expect(rows.map(row => row.path)).toEqual(['a/Design.md', 'b/design.md'])
    expect(documentAncestors('a/b/note.md')).toEqual(['', 'a', 'a/b'])
    expect(documentAncestors('note.md')).toEqual([''])
  })

  it('only flattens visible nodes in a large nested collection', () => {
    const entries = Array.from({ length: 10000 }, (_, index) => entry(`/docs/large/file-${index}.md`))
    const tree = buildDocumentTree(entries, [], '/docs')
    expect(visibleDocumentRows(tree, new Set(['']))).toHaveLength(2)
    expect(visibleDocumentRows(tree, new Set(['', 'large']))).toHaveLength(10002)
    expect(visibleDocumentRows(tree, new Set())).toHaveLength(1)
  })
})
