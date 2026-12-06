import { describe, expect, it } from 'vitest'
import {
  findByCollidingFilePath,
  joinDocumentRootPath,
  normalizeDocumentRelativePath,
  filePathFilename,
  filePathsCollide,
  filePathsMatch,
  documentRelativePathLabel,
} from './filePathIdentity'

describe('filePathIdentity', () => {
  it('matches macOS /tmp aliases and separator variants without folding case', () => {
    expect(filePathsMatch('/private/tmp/vault/Project\\Active.md', '/tmp/vault/Project/Active.md')).toBe(true)
    expect(filePathsMatch('/tmp/vault/Project.md', '/tmp/vault/project.md')).toBe(false)
  })

  it('uses case-insensitive comparison only for collision checks', () => {
    expect(filePathsCollide('/private/tmp/vault/Project.md', '/tmp/vault/project.md')).toBe(true)
    expect(findByCollidingFilePath([{ path: '/tmp/vault/project.md' }], '/private/tmp/vault/Project.md')).toEqual({
      path: '/tmp/vault/project.md',
    })
  })

  it('normalizes relative folder paths and labels', () => {
    expect(normalizeDocumentRelativePath(String.raw`/projects\active/`)).toBe('projects/active')
    expect(documentRelativePathLabel(String.raw`/projects\active/`)).toBe('active')
  })

  it('joins document root paths without changing Windows verbatim roots', () => {
    const documentRootPath = String.raw`\\?\C:\Users\alex\Ink`
    expect(joinDocumentRootPath(documentRootPath, 'note.md')).toBe(String.raw`\\?\C:\Users\alex\Ink/note.md`)
  })

  it('extracts filenames from slash or backslash paths', () => {
    expect(filePathFilename(String.raw`C:\Users\alex\Ink\note.md`)).toBe('note.md')
  })
})
