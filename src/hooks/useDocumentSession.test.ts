import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renameDocumentSessionPaths, useDocumentSession } from './useDocumentSession'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

const entry = (name: string) => normalizeFileEntry({ path: `/docs/${name}.md`, filename: `${name}.md` })
const key = 'markdown-editor:tabs:/docs'

describe('document session', () => {
  beforeEach(() => localStorage.clear())

  it('updates inactive folder sessions after a file moves, preserving selection and tab order', () => {
    const standalone = 'markdown-editor:tabs:standalone'
    localStorage.setItem(standalone, JSON.stringify({ paths: ['/docs/one.md', '/docs/two.md'], active: '/docs/one.md' }))
    localStorage.setItem(key, JSON.stringify({ paths: ['/docs/two.md', '/docs/one.md', '/other/moved.md'], active: '/docs/two.md' }))
    localStorage.setItem('unrelated', JSON.stringify({ paths: ['/docs/one.md'] }))
    renameDocumentSessionPaths('/docs/one.md', '/other/moved.md')
    expect(JSON.parse(localStorage.getItem(standalone) ?? 'null')).toEqual({ paths: ['/other/moved.md', '/docs/two.md'], active: '/other/moved.md' })
    expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual({ paths: ['/docs/two.md', '/other/moved.md'], active: '/docs/two.md' })
    expect(JSON.parse(localStorage.getItem('unrelated') ?? 'null')).toEqual({ paths: ['/docs/one.md'] })
  })

  it('leaves corrupt and nonmatching sessions untouched during a rename', () => {
    localStorage.setItem(key, 'damaged')
    localStorage.setItem('markdown-editor:tabs:standalone', JSON.stringify({ paths: ['/docs/one.md.bak'], active: null }))
    renameDocumentSessionPaths('/docs/one.md', '/docs/renamed.md')
    expect(localStorage.getItem(key)).toBe('damaged')
    expect(JSON.parse(localStorage.getItem('markdown-editor:tabs:standalone') ?? 'null')).toEqual({ paths: ['/docs/one.md.bak'], active: null })
  })

  it('restores the active document without opening each background tab', async () => {
    localStorage.setItem(key, JSON.stringify({ paths: ['/docs/one.md', '/docs/missing.md', '/docs/two.md'], active: '/docs/one.md' }))
    const openDocument = vi.fn().mockResolvedValue(undefined)
    renderHook(() => useDocumentSession({ scope: '/docs', enabled: true, isDocumentIndexLoading: false, tabs: [], activeTabPath: null, entries: [entry('one'), entry('two')], openDocument }))
    await waitFor(() => expect(openDocument.mock.calls.map(([document]) => document.path)).toEqual(['/docs/one.md']))
  })

  it('restores background references without resolving their file contents', async () => {
    localStorage.setItem(key, JSON.stringify({ paths: ['/docs/slow.md', '/docs/one.md', '/docs/one.md'], active: '/docs/one.md' }))
    const resolveEntry = vi.fn(() => new Promise<null>(() => {}))
    const openDocument = vi.fn().mockResolvedValue(undefined)
    const restoreTabs = vi.fn()
    renderHook(() => useDocumentSession({ scope: '/docs', enabled: true, isDocumentIndexLoading: false,
      tabs: [], activeTabPath: null, entries: [entry('one')], openDocument, resolveEntry, restoreTabs }))
    await waitFor(() => expect(restoreTabs).toHaveBeenCalledWith(['/docs/slow.md', '/docs/one.md']))
    expect(openDocument.mock.calls.map(([document]) => document.path)).toEqual(['/docs/one.md'])
    expect(resolveEntry).not.toHaveBeenCalled()
  })

  it('persists file references without storing document content', async () => {
    renderHook(() => useDocumentSession({ scope: '/docs', enabled: true, isDocumentIndexLoading: false, tabs: [{ entry: entry('private'), content: 'private contents' }], activeTabPath: '/docs/private.md', entries: [], openDocument: vi.fn() }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem(key) ?? '{}')).toEqual({ paths: ['/docs/private.md'], active: '/docs/private.md' }))
    expect(localStorage.getItem(key)).not.toContain('private contents')
  })

  it('loads saved external documents before their background folder scan finishes', async () => {
    localStorage.setItem(key, JSON.stringify({ paths: ['/other/report.md', '/docs/one.md'], active: '/other/report.md' }))
    const external = { ...entry('report'), path: '/other/report.md' }
    const resolveEntry = vi.fn(async () => external)
    const openDocument = vi.fn().mockResolvedValue(undefined)
    renderHook(() => useDocumentSession({ scope: '/docs', enabled: true, isDocumentIndexLoading: false, tabs: [], activeTabPath: null,
      entries: [entry('one')], openDocument, resolveEntry }))
    await waitFor(() => expect(openDocument.mock.calls.map(([document]) => document.path)).toEqual(['/other/report.md']))
  })
  it('does not replace an explicitly opened document with an old session', async () => {
    localStorage.setItem(key, JSON.stringify({ paths: ['/docs/old.md'], active: '/docs/old.md' }))
    const openDocument = vi.fn()
    renderHook(() => useDocumentSession({ scope: '/docs', enabled: true, isDocumentIndexLoading: false,
      tabs: [{ entry: entry('chosen'), content: '# Chosen' }], activeTabPath: '/docs/chosen.md',
      entries: [entry('old'), entry('chosen')], openDocument }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem(key) ?? '{}').active).toBe('/docs/chosen.md'))
    expect(openDocument).not.toHaveBeenCalled()
  })

})
