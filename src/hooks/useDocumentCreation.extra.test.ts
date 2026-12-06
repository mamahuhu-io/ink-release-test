import { describe, it, expect } from 'vitest'
import { slugify, buildNewEntry, buildDocumentContent, resolveNewDocument } from './useDocumentCreation'

describe('slugify', () => {
  it('converts text to lowercase kebab-case', () => {
    expect(slugify('Hello World')).toBe('hello-world')
  })

  it('removes special characters', () => {
    expect(slugify('My Project! @#$%')).toBe('my-project')
  })

  it('strips leading and trailing hyphens', () => {
    expect(slugify('--hello--')).toBe('hello')
  })

  it('handles empty string with fallback', () => {
    expect(slugify('')).toBe('untitled')
  })

  it('collapses multiple separators into one hyphen', () => {
    expect(slugify('hello   world---foo')).toBe('hello-world-foo')
  })

  it('returns fallback for strings with only special characters', () => {
    // slugify('+++') should not return empty string — it causes invalid paths
    expect(slugify('+++')).not.toBe('')
    expect(slugify('!!!')).not.toBe('')
    expect(slugify('---')).not.toBe('')
    expect(slugify('@#$')).not.toBe('')
  })
})

describe('buildNewEntry', () => {
  it('creates a FileEntry with correct fields', () => {
    const entry = buildNewEntry({ path: '/vault/my-note.md', slug: 'my-note', title: 'My Note' })

    expect(entry.path).toBe('/vault/my-note.md')
    expect(entry.filename).toBe('my-note.md')
    expect(entry.title).toBe('My Note')
    expect(entry.isA).toBe('Note')
    expect(entry.status).toBeNull()
    expect(entry.archived).toBe(false)
    expect(entry.modifiedAt).toBeGreaterThan(0)
    expect(entry.createdAt).toBe(entry.modifiedAt)
  })

  it('initializes new documents without a status', () => {
    const entry = buildNewEntry({ path: '/vault/topic/ai.md', slug: 'ai', title: 'AI' })
    expect(entry.status).toBeNull()
  })
})

describe('buildDocumentContent', () => {
  it('generates a heading for a named document', () => {
    const content = buildDocumentContent({ title: 'My Note' })
    expect(content).toBe('# My Note\n')
  })

  it('returns empty source for an unnamed document', () => {
    const content = buildDocumentContent({ title: null })
    expect(content).toBe('')
  })

  it('does not generate application metadata', () => {
    const content = buildDocumentContent({ title: 'AI' })
    expect(content).toBe('# AI\n')
  })

  it('does not inject an empty heading', () => {
    const content = buildDocumentContent({ title: null })
    expect(content).toBe('')
  })
})

describe('resolveNewDocument', () => {
  it('creates note at document root root', () => {
    const { entry, content } = resolveNewDocument({ title: 'My Project', documentRootPath: '/my/vault' })
    expect(entry.path).toBe('/my/vault/my-project.md')
    expect(entry.isA).toBe('Note')
    expect(entry.status).toBeNull()
    expect(content).toBe('# My Project\n')
    expect(content).not.toContain('status:')
  })

  it('creates a titled document at the selected root', () => {
    const { entry, content } = resolveNewDocument({ title: 'First Recipe', documentRootPath: '/my/vault' })
    expect(entry.path).toBe('/my/vault/first-recipe.md')
    expect(entry.status).toBeNull()
    expect(content).not.toContain('status:')
  })

  it('starts topic-titled documents without a status', () => {
    const { entry, content } = resolveNewDocument({ title: 'Machine Learning', documentRootPath: '/my/vault' })
    expect(entry.status).toBeNull()
    expect(content).not.toContain('status:')
  })

  it('starts person-titled documents without a status', () => {
    const { entry } = resolveNewDocument({ title: 'John Doe', documentRootPath: '/my/vault' })
    expect(entry.status).toBeNull()
  })

  it('uses provided document root path', () => {
    const { entry, content } = resolveNewDocument({ title: 'Test', documentRootPath: '/other/vault' })
    expect(entry.path).toBe('/other/vault/test.md')
    expect(entry.status).toBeNull()
    expect(content).not.toContain('status:')
  })

  it('produces a valid path for a title with special characters', () => {
    const { entry } = resolveNewDocument({ title: 'Q&A / Ops', documentRootPath: '/vault' })
    expect(entry.path).not.toContain('//')
    expect(entry.path).toMatch(/\.md$/)
    expect(entry.filename).not.toBe('.md')
  })

  it('uses a safe filename for an all-special-character title', () => {
    const { entry } = resolveNewDocument({ title: '@#$%', documentRootPath: '/vault' })
    expect(entry.path).not.toContain('//')
    expect(entry.path).toMatch(/\.md$/)
  })
})
