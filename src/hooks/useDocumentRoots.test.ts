import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { useDocumentRoots } from './useDocumentRoots'

const { localStorage } = globalThis

beforeEach(() => localStorage.clear())

it('does not restore secondary directory access from recent folders or old session state', () => {
  localStorage.setItem('markdown-editor:roots:/docs', JSON.stringify(['/other']))
  const registered = [{ path: '/docs', label: 'Docs' }, { path: '/other', label: 'Other' }]
  const { result } = renderHook(() => useDocumentRoots('/docs', registered))
  expect(result.current.paths).toEqual(['/docs'])
})

it('does not authorize removed or unavailable folders from stored session data', () => {
  localStorage.setItem('markdown-editor:roots:/docs', JSON.stringify(['/removed', '/offline']))
  const { result } = renderHook(() => useDocumentRoots('/docs', [{ path: '/offline', label: 'Offline', available: false }]))
  expect(result.current.paths).toEqual(['/docs'])
})

it('projects document roots without graph mount, default or alias state', () => {
  const registered = [{ path: '/docs', label: 'Docs', color: '#112233', icon: 'folder',
    shortLabel: 'D', mounted: false, managedDefault: true, alias: 'graph-alias' }]
  const { result } = renderHook(() => useDocumentRoots('/docs', registered))
  expect(result.current.folders).toEqual([{
    path: '/docs', label: 'Docs', color: '#112233', icon: 'folder', shortLabel: 'D',
  }])
  expect(result.current.paths).toEqual(['/docs'])
})

it('updates the indexed directory when selection changes and leaves standalone files unindexed', () => {
  const registered = [{ path: '/docs', label: 'Docs' }, { path: '/other', label: 'Other' }]
  const { result, rerender } = renderHook(({ scope }) => useDocumentRoots(scope, registered), {
    initialProps: { scope: '/docs' },
  })
  rerender({ scope: '/other' })
  expect(result.current.paths).toEqual(['/other'])
  rerender({ scope: '' })
  expect(result.current.paths).toEqual([])
  expect(result.current.folders).toEqual([])
})
