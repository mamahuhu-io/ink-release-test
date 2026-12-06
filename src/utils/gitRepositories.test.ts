import { describe, expect, it } from 'vitest'
import type { DocumentRoot } from '../models/documentRoots'
import { activeGitRepositories, validGitRepositoryPath } from './gitRepositories'

const roots: DocumentRoot[] = [
  { label: 'Personal', path: '/personal', available: true },
  { label: 'Research', path: '/research', available: true },
]

describe('activeGitRepositories', () => {
  it('uses only the explicitly selected directory for Git operations', () => {
    expect(activeGitRepositories({ documentRootPath: '/research', roots })).toEqual([
      { path: '/research', label: 'Research' },
    ])
  })

  it('keeps an explicitly selected directory absent from recent folders', () => {
    expect(activeGitRepositories({ documentRootPath: '/other', roots })).toEqual([
      { path: '/other', label: 'other' },
    ])
  })

  it('does not infer a Git directory from recent folders when selection is empty', () => {
    expect(activeGitRepositories({ documentRootPath: ' ', roots })).toEqual([])
  })

  it('falls back to the path name when directory metadata has no label', () => {
    expect(activeGitRepositories({ documentRootPath: '/docs', roots: [{ path: '/docs', label: '' }] })).toEqual([
      { path: '/docs', label: 'docs' },
    ])
  })

  it('uses the selected directory display label', () => {
    expect(activeGitRepositories({ documentRootPath: '/docs', roots: [{ path: '/docs', label: ' Documents ' }] })).toEqual([
      { path: '/docs', label: 'Documents' },
    ])
  })

  it('keeps an unavailable selection for existing availability recovery rather than switching directories', () => {
    expect(activeGitRepositories({ documentRootPath: '/research', roots: [{ ...roots[1], available: false }, roots[0]] })).toEqual([
      { path: '/research', label: 'Research' },
    ])
  })

  it('does not let legacy mount or managed-default metadata add a Git directory', () => {
    const metadata = [
      { ...roots[0], managedDefault: true, mounted: true },
      { ...roots[1], mounted: false },
    ]
    expect(activeGitRepositories({ documentRootPath: '/research', roots: metadata })).toEqual([
      { path: '/research', label: 'Research' },
    ])
  })
})

describe('validGitRepositoryPath', () => {
  const repositories = [
    { path: '/default', label: 'Default' },
    { path: '/research', label: 'Research' },
  ]

  it('keeps a selected repository when it is still available', () => {
    expect(validGitRepositoryPath('/research', repositories, '/default')).toBe('/research')
  })

  it('falls back to the default repository when selection disappears', () => {
    expect(validGitRepositoryPath('/missing', repositories, '/default')).toBe('/default')
  })
})
