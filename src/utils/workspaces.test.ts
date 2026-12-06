import { describe, expect, it } from 'vitest'
import type { DocumentRoot } from '../models/documentRoots'
import type { FileEntry } from '../types'
import {
  filterEntriesToVisibleWorkspaces,
  documentRootPathForEntry,
  workspaceIdentityFromDocumentRoot,
} from './workspaces'

describe('workspaceIdentityFromDocumentRoot', () => {
  it('falls back to the path name when native omits a document root label', () => {
    const workspace = workspaceIdentityFromDocumentRoot({
      path: '/Users/luca/Workspace/laputa',
    } as DocumentRoot)

    expect(workspace.label).toBe('laputa')
    expect(workspace.alias).toBe('laputa')
    expect(workspace.shortLabel).toBe('LA')
  })

  it('keeps the slug path-derived when the display name changes', () => {
    const workspace = workspaceIdentityFromDocumentRoot({
      label: 'Personal Main',
      path: '/Users/luca/Workspace/laputa',
    } as DocumentRoot)

    expect(workspace.label).toBe('Personal Main')
    expect(workspace.alias).toBe('laputa')
  })

  it('uses a custom short label when one is configured', () => {
    const workspace = workspaceIdentityFromDocumentRoot({
      label: 'Personal Notes',
      path: '/personal',
      shortLabel: 'pxl-extra',
    } as DocumentRoot)

    expect(workspace.shortLabel).toBe('PXL')
  })
})

describe('filterEntriesToVisibleWorkspaces', () => {
  const entries = [
    { path: '/personal/a.md', workspace: { path: '/personal' } },
    { path: '/team/b.md', workspace: { path: '/team' } },
    { path: '/legacy/c.md' },
  ] as FileEntry[]

  it('filters workspace-backed entries to the selected visible paths', () => {
    expect(filterEntriesToVisibleWorkspaces(entries, ['/personal']).map((entry) => entry.path)).toEqual([
      '/personal/a.md',
      '/legacy/c.md',
    ])
  })

  it('returns all entries when no workspace visibility filter is active', () => {
    expect(filterEntriesToVisibleWorkspaces(entries, undefined)).toBe(entries)
  })
})

describe('documentRootPathForEntry', () => {
  it('uses the entry workspace before falling back to the active document root', () => {
    expect(documentRootPathForEntry({ workspace: { path: '/team' } } as FileEntry, '/personal')).toBe('/team')
    expect(documentRootPathForEntry({ workspace: null } as FileEntry, '/personal')).toBe('/personal')
  })
})

it('derives document provenance from the selected directory rather than graph metadata', () => {
  const root = { path: '/docs', label: 'Documents', alias: 'retired', mounted: false, managedDefault: true }
  const identity = workspaceIdentityFromDocumentRoot(root)
  expect(identity.path).toBe('/docs')
  expect(identity.alias).toBe('docs')
  expect(identity).not.toHaveProperty('mounted')
  expect(identity).not.toHaveProperty('defaultForNewNotes')
})
