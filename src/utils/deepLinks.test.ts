import { describe, expect, it } from 'vitest'
import {
  buildInkDeepLinkForEntry,
  parseInkDeepLink,
  relativePathForDocumentRootItem,
  resolveInkDeepLink,
  documentRootDeepLinkSlug,
  type DeepLinkDocumentRoot,
} from './deepLinks'

const workDocumentRoot: DeepLinkDocumentRoot = {
  label: 'Work Vault',
  path: '/Users/luca/Work Vault',
}

const personalDocumentRoot: DeepLinkDocumentRoot = {
  label: 'Personal Vault',
  path: '/Users/luca/Personal Vault',
}

describe('Ink deep links', () => {
  it('builds readable links with extensions and encoded path segments', () => {
    const result = buildInkDeepLinkForEntry({
      entry: { path: '/Users/luca/Work Vault/sponsorships/Acme call #1.md' },
      documentRootPath: workDocumentRoot.path,
      documentRoots: [workDocumentRoot],
    })

    expect(result).toEqual({
      ok: true,
      url: 'ink://work-vault/sponsorships/Acme%20call%20%231.md',
    })
  })

  it('round-trips unicode and URL-reserved path characters', () => {
    const url = 'ink://work-vault/books/Caf%C3%A9%20%26%20notes%3F%25.md'
    expect(parseInkDeepLink({ rawUrl: url })).toEqual({
      ok: true,
      relativePath: 'books/Café & notes?%.md',
      slug: 'work-vault',
      url,
    })
  })

  it('appends stable path hashes when document root slugs collide', () => {
    const first = { label: 'Work', path: '/Users/luca/One' }
    const second = { label: 'Work', path: '/Users/luca/Two' }

    const firstSlug = documentRootDeepLinkSlug(first, [first, second])
    const secondSlug = documentRootDeepLinkSlug(second, [first, second])

    expect(firstSlug).toMatch(/^work-[a-z0-9]{6}$/)
    expect(secondSlug).toMatch(/^work-[a-z0-9]{6}$/)
    expect(firstSlug).not.toBe(secondSlug)
  })

  it('resolves generated collision-safe slugs without opening the wrong document root', () => {
    const first = { label: 'Work', path: '/Users/luca/One' }
    const second = { label: 'Work', path: '/Users/luca/Two' }
    const slug = documentRootDeepLinkSlug(second, [first, second])

    expect(resolveInkDeepLink({ rawUrl: `ink://${slug}/note.md`, documentRoots: [first, second] })).toEqual({
      ok: true,
      absolutePath: '/Users/luca/Two/note.md',
      relativePath: 'note.md',
      documentRoot: second,
    })
  })

  it('rejects ambiguous handwritten base slugs', () => {
    const first = { label: 'Work', path: '/Users/luca/One' }
    const second = { label: 'Work', path: '/Users/luca/Two' }

    expect(resolveInkDeepLink({ rawUrl: 'ink://work/note.md', documentRoots: [first, second] })).toEqual({
      ok: false,
      error: 'ambiguous_document_root',
    })
  })

  it('rejects unknown and unavailable document roots', () => {
    expect(resolveInkDeepLink({ rawUrl: 'ink://missing/note.md', documentRoots: [workDocumentRoot] })).toEqual({
      ok: false,
      error: 'unknown_document_root',
    })
    expect(resolveInkDeepLink({
      rawUrl: 'ink://work-vault/note.md',
      documentRoots: [{ ...workDocumentRoot, available: false }],
    })).toEqual({
      ok: false,
      error: 'unavailable_document_root',
    })
  })

  it('rejects path traversal and encoded separators', () => {
    expect(parseInkDeepLink({ rawUrl: 'ink://work-vault/../secret.md' })).toEqual({
      ok: false,
      error: 'unsafe_path',
    })
    expect(parseInkDeepLink({ rawUrl: 'ink://work-vault/folder%2Fsecret.md' })).toEqual({
      ok: false,
      error: 'unsafe_path',
    })
  })

  it('requires target files to stay inside a known document root root', () => {
    expect(relativePathForDocumentRootItem({
      itemPath: '/Users/luca/Work Vault/docs/adr/0129.md',
      documentRootPath: workDocumentRoot.path,
    })).toBe('docs/adr/0129.md')
    expect(relativePathForDocumentRootItem({
      itemPath: '/Users/luca/Work Vaults/docs/adr/0129.md',
      documentRootPath: workDocumentRoot.path,
    })).toBeNull()
    expect(buildInkDeepLinkForEntry({
      entry: { path: '/Users/luca/Personal Vault/note.md' },
      documentRootPath: workDocumentRoot.path,
      documentRoots: [workDocumentRoot, personalDocumentRoot],
    })).toEqual({
      ok: false,
      error: 'outside_document_root',
    })
  })
})
