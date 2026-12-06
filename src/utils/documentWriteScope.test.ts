import { describe, expect, it } from 'vitest'
import { canWriteDocumentPath } from './documentPathScope'

describe('explicit document write scope', () => {
  it('authorizes an individual file without its parent, siblings, or child paths', () => {
    const scope = { directories: [], files: ['/outside/chosen.md'] }
    expect(canWriteDocumentPath('/outside/chosen.md', scope)).toBe(true)
    expect(canWriteDocumentPath('/outside/private.md', scope)).toBe(false)
    expect(canWriteDocumentPath('/outside', scope)).toBe(false)
    expect(canWriteDocumentPath('/outside/chosen.md/child.md', scope)).toBe(false)
  })

  it('combines explicit directory and file permissions without treating an empty root as universal', () => {
    const scope = { directories: ['', '/docs'], files: ['/outside/chosen.md'] }
    expect(canWriteDocumentPath('/docs/nested/document.md', scope)).toBe(true)
    expect(canWriteDocumentPath('/outside/chosen.md', scope)).toBe(true)
    expect(canWriteDocumentPath('/private/document.md', scope)).toBe(false)
  })
})
