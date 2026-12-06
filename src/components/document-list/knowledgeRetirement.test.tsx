import { act, fireEvent, renderHook, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { normalizeFileEntry } from '../../utils/fileIndexNormalization'
import { saveSortPreferences, loadSortPreferences } from '../../utils/documentListHelpers'
import { useDocumentListSort } from './useDocumentListSort'
import { useListPropertyPicker } from './useListPropertyPicker'
import { renderDocumentList } from '../../test-utils/documentListTestUtils'

beforeEach(() => localStorage.clear())

it('offers ordinary folder creation without retired archive controls', () => {
  const entry = normalizeFileEntry({ path: '/docs/report.md', title: 'Report', properties: { owner: 'Team' } })
  const onCreateDocument = vi.fn()
  renderDocumentList({ entries: [entry], selection: { kind: 'folder', path: '', rootPath: '/docs' }, onCreateDocument })
  expect(screen.queryByRole('tab', { name: /Archived/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'New document' }))
  expect(onCreateDocument).toHaveBeenCalledWith({ creationPath: 'folder_header', folderPath: '', documentRootPath: '/docs' })
  expect(entry.properties).toEqual({ owner: 'Team' })
})

it('keeps sorting preferences local without migrating or writing a knowledge type', () => {
  const typeDocument = normalizeFileEntry({ path: '/docs/project.md', title: 'Project', isA: 'Type' })
  const onUpdateTypeSort = vi.fn()
  const updateEntry = vi.fn()
  const options = {
    entries: [typeDocument], selection: { kind: 'filter', filter: 'all' } as const,
    modifiedPathSet: new Set<string>(), modifiedSuffixes: [], onUpdateTypeSort, updateEntry,
  }
  saveSortPreferences({ __list__: { option: 'title', direction: 'asc' } })
  const { result } = renderHook(() => useDocumentListSort(options))
  expect(onUpdateTypeSort).not.toHaveBeenCalled()
  act(() => result.current.handleSortChange('__list__', 'created', 'desc'))
  expect(result.current.listSort).toBe('created')
  expect(Object.values(loadSortPreferences())).toContainEqual({ option: 'created', direction: 'desc' })
  expect(onUpdateTypeSort).not.toHaveBeenCalled()
  expect(updateEntry).not.toHaveBeenCalled()
  expect(typeDocument.sort).toBeNull()
})

it('does not offer knowledge-type column editing while preserving ordinary list columns', () => {
  const typeDocument = normalizeFileEntry({ path: '/docs/project.md', title: 'Project', isA: 'Type' })
  const onUpdateTypeSort = vi.fn()
  const options = {
    entries: [typeDocument], selection: { kind: 'filter', filter: 'all' } as const,
    typeEntryMap: { Project: typeDocument }, onUpdateTypeSort,
  }
  const { result } = renderHook(() => useListPropertyPicker(options))
  expect(result.current.propertyPicker).toBeNull()
  expect(onUpdateTypeSort).not.toHaveBeenCalled()
  const onSave = vi.fn()
  const { result: ordinary } = renderHook(() => useListPropertyPicker({
    ...options, selection: { kind: 'filter', filter: 'all' },
    onUpdateAllDocumentsDocumentListProperties: onSave,
  }))
  act(() => ordinary.current.propertyPicker?.onSave(['status']))
  expect(onSave).toHaveBeenCalledWith(['status'])
})
