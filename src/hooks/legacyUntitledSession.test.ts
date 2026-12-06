import { renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useDocumentSession } from './useDocumentSession'
import { normalizeFileEntry } from '../utils/fileIndexNormalization'

it('restores a legacy untitled file by its real path without converting or consuming draft identities', async () => {
  const entry = normalizeFileEntry({ path: '/legacy/untitled.md', filename: 'untitled.md' })
  const draftSession = JSON.stringify({ active: 'independent-private-draft' })
  localStorage.setItem('ink:draft-session:v1', draftSession)
  localStorage.setItem('markdown-editor:tabs:/legacy', JSON.stringify({ paths: [entry.path], active: entry.path }))
  const open = vi.fn().mockResolvedValue(undefined)
  renderHook(() => useDocumentSession({ scope: '/legacy', enabled: true, isDocumentIndexLoading: false, tabs: [], activeTabPath: null, entries: [entry], openDocument: open }))
  await waitFor(() => expect(open).toHaveBeenCalledWith(entry))
  expect(localStorage.getItem('ink:draft-session:v1')).toBe(draftSession)
})
