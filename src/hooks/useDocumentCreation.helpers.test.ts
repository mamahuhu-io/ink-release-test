import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../types'
import { buildNewEntry, buildDocumentContent, planNewDocumentCreation, resolveNewDocument, slugify } from './useDocumentCreation'

const makeEntry = (overrides: Partial<FileEntry> = {}): FileEntry => ({
  path: '/vault/test.md', filename: 'test.md', title: 'Test Note', isA: 'Note',
  aliases: [], belongsTo: [], relatedTo: [], status: 'Active', archived: false,
  modifiedAt: 1700000000, createdAt: 1700000000, fileSize: 100, snippet: '',
  wordCount: 0, relationships: {}, icon: null, color: null, order: null,
  outgoingLinks: [], template: null, sort: null, sidebarLabel: null,
  view: null, visible: null, properties: {}, organized: false, favorite: false,
  favoriteIndex: null, listPropertiesDisplay: [], hasH1: false,
  ...overrides,
})

describe('slugify', () => {
  it('converts text to lowercase kebab-case', () => {
    expect(slugify('Hello World')).toBe('hello-world')
  })

  it('preserves unicode letters when building filenames', () => {
    expect(slugify('停智慧')).toBe('停智慧')
  })

  it('removes special characters', () => {
    expect(slugify('My Project! @#$%')).toBe('my-project')
  })

  it('handles empty string with fallback', () => {
    expect(slugify('')).toBe('untitled')
  })

  it('returns fallback for strings with only special characters', () => {
    expect(slugify('+++')).not.toBe('')
    expect(slugify('---')).not.toBe('')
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
  })

  it('initializes new documents without a status', () => {
    const entry = buildNewEntry({ path: '/vault/ai.md', slug: 'ai', title: 'AI' })
    expect(entry.status).toBeNull()
  })
})

describe('buildDocumentContent', () => {
  it('generates a heading for a named document', () => {
    expect(buildDocumentContent({ title: 'My Note' })).toBe('# My Note\n')
  })

  it('returns empty source for an unnamed document', () => {
    expect(buildDocumentContent({ title: null })).toBe('')
  })

  it('does not generate application metadata', () => {
    expect(buildDocumentContent({ title: 'AI' })).toBe('# AI\n')
  })

  it('does not inject an empty heading', () => {
    expect(buildDocumentContent({ title: null })).toBe('')
  })
})

describe('resolveNewDocument', () => {
  it('creates note at document root root', () => {
    const { entry, content } = resolveNewDocument({ title: 'My Project', documentRootPath: '/vault' })
    expect(entry.path).toBe('/vault/my-project.md')
    expect(entry.isA).toBe('Note')
    expect(entry.status).toBeNull()
    expect(content).toBe('# My Project\n')
    expect(content).not.toContain('status:')
  })

  it('starts topic-titled documents without a status', () => {
    const { entry } = resolveNewDocument({ title: 'ML', documentRootPath: '/vault' })
    expect(entry.status).toBeNull()
  })

  it('does not add a status to a new document', () => {
    const { entry, content } = resolveNewDocument({ title: 'Reflection', documentRootPath: '/vault' })
    expect(entry.status).toBeNull()
    expect(content).not.toContain('status:')
  })

  it('creates notes in the configured default workspace and keeps its identity', () => {
    const { entry } = resolveNewDocument({ title: 'Team Brief', documentRootPath: '/personal', preferredCreationRootPath: '/team', documentRoots: [
        { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
        { label: 'Team Notes', path: '/team', alias: 'team', color: 'green', available: true, mounted: true },
      ] })

    expect(entry.path).toBe('/team/team-brief.md')
    expect(entry.workspace).toMatchObject({
      label: 'Team Notes',
      alias: 'team',
      path: '/team',
      color: 'green',
    })
  })

  it('falls back to the active workspace when the default workspace is unavailable', () => {
    const { entry } = resolveNewDocument({ title: 'Local Brief', documentRootPath: '/personal', preferredCreationRootPath: '/team', documentRoots: [
        { label: 'Personal', path: '/personal', alias: 'personal', available: true, mounted: true },
        { label: 'Team Notes', path: '/team', alias: 'team', available: false, mounted: true },
      ] })

    expect(entry.path).toBe('/personal/local-brief.md')
    expect(entry.workspace?.alias).toBe('personal')
  })

  it('blocks creation when macOS /tmp aliases point at the same note path', () => {
    const plan = planNewDocumentCreation({ entries: [makeEntry({ path: '/private/tmp/ink-vault/briefing.md', filename: 'briefing.md' })], title: 'Briefing', documentRootPath: '/tmp/ink-vault' })

    expect(plan.status).toBe('blocked')
  })
})
