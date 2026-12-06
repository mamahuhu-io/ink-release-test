import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../types'
import { resolveWikilinkCreationRequest } from './wikilinkCreation'

const sourceEntry = {
  path: '/personal/projects/source.md',
  workspace: {
    path: '/personal',
  },
} as FileEntry

const documentRoots = [
  { label: 'Personal', alias: 'personal', path: '/personal' },
  { label: 'Team', alias: 'team', path: '/team' },
]

describe('resolveWikilinkCreationRequest', () => {
  it('creates simple targets beside the source note', () => {
    expect(resolveWikilinkCreationRequest({
      fallbackDocumentRootPath: '/personal',
      sourceEntry,
      target: 'new-note-topic',
      documentRoots,
    })).toEqual({
      destination: {
        relativePath: 'projects/new-note-topic.md',
        documentRootPath: '/personal',
      },
      title: 'New Note Topic',
    })
  })

  it('uses explicit workspace and folder targets without using the visible alias as the title', () => {
    expect(resolveWikilinkCreationRequest({
      fallbackDocumentRootPath: '/personal',
      sourceEntry,
      target: 'team/roadmap/new-topic|Visible Label',
      documentRoots,
    })).toEqual({
      destination: {
        relativePath: 'roadmap/new-topic.md',
        documentRootPath: '/team',
      },
      title: 'New Topic',
    })
  })

  it('keeps path traversal inside the selected workspace', () => {
    expect(resolveWikilinkCreationRequest({
      fallbackDocumentRootPath: '/personal',
      sourceEntry,
      target: '../../outside',
      documentRoots,
    })?.destination).toEqual({
      relativePath: 'outside.md',
      documentRootPath: '/personal',
    })
  })
})

it('does not use a retired graph alias to redirect creation to another directory', () => {
  const roots = [{ label: 'Other', path: '/other', alias: 'team', mounted: true }]
  expect(resolveWikilinkCreationRequest({ fallbackDocumentRootPath: '/personal', sourceEntry, target: 'team/new-topic', documentRoots: roots })?.destination).toEqual({
    relativePath: 'team/new-topic.md', documentRootPath: '/personal',
  })
})

it('uses an explicitly selected directory despite an obsolete mount flag', () => {
  const roots = [{ label: 'Team', path: '/team', mounted: false, available: true }]
  expect(resolveWikilinkCreationRequest({ fallbackDocumentRootPath: '/personal', sourceEntry, target: 'team/new-topic', documentRoots: roots })?.destination).toEqual({
    relativePath: 'new-topic.md', documentRootPath: '/team',
  })
})
