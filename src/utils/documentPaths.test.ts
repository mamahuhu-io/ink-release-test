import { describe, expect, it } from 'vitest'
import { documentRootForPath } from './documentPaths'

describe('documentRootForPath', () => {
  it.each([
    { path: '/docs/nested/note.md', roots: ['/docs', '/docs/nested'], expected: '/docs/nested' },
    { path: '/docs/nested/note.md', roots: ['/docs////////////////', '/docs/nested'], expected: '/docs/nested' },
    { path: '/docs/nested/../note.md', roots: ['/docs/nested', '/docs'], expected: '/docs' },
    { path: '/docs/../outside/note.md', roots: ['/docs'], expected: null },
    { path: '/docs/./nested//note.md', roots: ['/docs/nested/'], expected: '/docs/nested/' },
    { path: '/docs/note.md', roots: ['/docs/sub/..'], expected: '/docs/sub/..' },
    { path: '/docs-other/note.md', roots: ['/docs'], expected: null },
    { path: '/Docs/note.md', roots: ['/docs'], expected: null },
    { path: '/note.md', roots: ['/'], expected: '/' },
    { path: '/private/tmp/docs/note.md', roots: ['/tmp/docs'], expected: '/tmp/docs' },
    { path: '/tmp/docs/note.md', roots: ['/private/tmp/docs'], expected: '/private/tmp/docs' },
    { path: String.raw`c:\DOCS\nested\note.md`, roots: ['C:/docs'], expected: 'C:/docs' },
    { path: 'C:/docs/note.md', roots: ['C:/'], expected: 'C:/' },
    { path: 'D:/docs/note.md', roots: ['C:/docs'], expected: null },
    { path: String.raw`\\?\C:\docs\note.md`, roots: ['c:/DOCS'], expected: 'c:/DOCS' },
    { path: String.raw`\\Server\Share\docs\note.md`, roots: ['//server/share/DOCS'], expected: '//server/share/DOCS' },
    { path: String.raw`\\?\UNC\Server\Share\note.md`, roots: ['//server/share'], expected: '//server/share' },
    { path: '//server/other/note.md', roots: ['//server/share'], expected: null },
    { path: '//server/share/../other/note.md', roots: ['//server/other'], expected: null },
    { path: '/docs', roots: ['/docs'], expected: null },
    { path: 'docs/note.md', roots: ['docs'], expected: null },
    { path: 'C:docs/note.md', roots: ['C:docs'], expected: null },
    { path: '/docs/note.md', roots: ['', 'docs', '/other'], expected: null },
    { path: '', roots: ['/'], expected: null },
    { path: '/docs/invalid\0.md', roots: ['/docs'], expected: null },
  ])('resolves $path against $roots', ({ path, roots, expected }) => {
    expect(documentRootForPath(path, roots)).toBe(expected)
  })
})
