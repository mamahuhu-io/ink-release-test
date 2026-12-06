import { renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useDocumentSession } from './useDocumentSession'

it('starts editor loading before waiting for the restored document read', async () => {
  globalThis.localStorage.setItem('markdown-editor:tabs:/docs', JSON.stringify({ paths: ['/docs/a.md'], active: '/docs/a.md' }))
  const preloadEditor = vi.fn()
  const resolveEntry = vi.fn(() => new Promise<null>(() => {}))
  const options = { scope: '/docs', enabled: true, isDocumentIndexLoading: false, tabs: [], activeTabPath: null,
    entries: [], openDocument: vi.fn(), resolveEntry, preloadEditor }
  const { unmount } = renderHook(() => useDocumentSession(options))
  await waitFor(() => expect(resolveEntry).toHaveBeenCalled())
  expect(preloadEditor).toHaveBeenCalledOnce()
  unmount()
  globalThis.localStorage.removeItem('markdown-editor:tabs:/docs')
})
