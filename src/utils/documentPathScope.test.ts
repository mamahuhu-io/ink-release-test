import { describe, expect, it } from 'vitest'
import { canWriteDocumentPath, isPathInsideDocumentRoot } from './documentPathScope'

describe('document path scope', () => {
  it('matches expanded document paths against tilde document roots', () => {
    expect(canWriteDocumentPath(
      '/Users/luca/Workspace/refactoring-documents/notes/example.md',
      '~/Workspace/refactoring-documents',
    )).toBe(true)
  })

  it('rejects expanded paths outside a tilde document root', () => {
    expect(isPathInsideDocumentRoot(
      '/Users/luca/Workspace/refactoring-documents-archive/notes/example.md',
      '~/Workspace/refactoring-documents',
    )).toBe(false)
  })
})
