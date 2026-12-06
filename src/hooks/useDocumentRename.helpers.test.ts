import { moveToastMessage, moveWorkspaceToastMessage, renameErrorMessage, moveDocumentErrorMessage } from './documentRenamePresentation'
import { describe, it, expect } from 'vitest'
import { makeRenameEntry as makeEntry } from '../test-utils/documentEntryFixtures'
import { needsRenameOnSave, buildRenamedEntry, renameToastMessage } from './useDocumentRename'

describe('needsRenameOnSave', () => {
  it('returns true when filename does not match title slug', () => {
    expect(needsRenameOnSave('My New Note', 'untitled-note.md')).toBe(true)
  })

  it('returns false when filename matches title slug', () => {
    expect(needsRenameOnSave('My Note', 'my-note.md')).toBe(false)
  })

  it('returns false for untitled note with matching slug', () => {
    expect(needsRenameOnSave('Untitled note', 'untitled-note.md')).toBe(false)
  })
})

describe('buildRenamedEntry', () => {
  it('creates entry with new title and path', () => {
    const entry = makeEntry({ path: '/vault/old.md', filename: 'old.md', title: 'Old' })
    const renamed = buildRenamedEntry(entry, 'New Title', '/vault/new-title.md')
    expect(renamed.path).toBe('/vault/new-title.md')
    expect(renamed.title).toBe('New Title')
    expect(renamed.filename).toBe('new-title.md')
    expect(renamed.isA).toBe('Note')
  })

  it('preserves other entry fields', () => {
    const entry = makeEntry({ status: 'Done', aliases: ['x'] })
    const renamed = buildRenamedEntry(entry, 'Renamed', '/vault/renamed.md')
    expect(renamed.status).toBe('Done')
    expect(renamed.aliases).toEqual(['x'])
  })

  it('derives the filename from the backend path for Unicode titles', () => {
    const entry = makeEntry({ path: '/vault/old.md', filename: 'old.md', title: 'Old' })
    const renamed = buildRenamedEntry(entry, '你好', '/vault/你好.md')
    expect(renamed.path).toBe('/vault/你好.md')
    expect(renamed.filename).toBe('你好.md')
    expect(renamed.title).toBe('你好')
  })
})

describe('renameToastMessage', () => {
  it('returns "Renamed" when no files updated', () => {
    expect(renameToastMessage(0, 0)).toBe('File renamed.')
  })

  it('returns singular when 1 file updated', () => {
    expect(renameToastMessage(1, 0)).toBe('Files with updated links: 1.')
  })

  it('returns plural when multiple files updated', () => {
    expect(renameToastMessage(3, 0)).toBe('Files with updated links: 3.')
  })

  it('surfaces failed linked-note rewrites even when some updates succeeded', () => {
    expect(renameToastMessage(2, 1)).toBe('Files with updated links: 2. Files needing manual link updates: 1.')
  })

  it('surfaces failed linked-note rewrites when none of them updated cleanly', () => {
    expect(renameToastMessage(0, 2)).toBe('File renamed. Files needing manual link updates: 2.')
  })
})



describe('localized file operation feedback', () => {
  it.each([
    [0, 0, 'Moved to "projects".'],
    [1, 0, 'Moved to "projects". Files with updated links: 1.'],
    [0, 2, 'Moved to "projects". Files needing manual link updates: 2.'],
    [2, 1, 'Moved to "projects". Files with updated links: 2. Files needing manual link updates: 1.'],
  ])('retains move and link-update counts (%i/%i)', (updated, failed, expected) => {
    expect(moveToastMessage('projects', updated, failed)).toBe(expected)
    expect(moveWorkspaceToastMessage('projects', updated, failed)).toBe(expected)
  })

  it('uses the selected locale for rename and move feedback', () => {
    expect(renameToastMessage(0, 0, 'zh-CN')).toBe('文件已重命名。')
    expect(renameToastMessage(2, 1, 'zh-CN')).toBe('已更新链接的文件数：2。需要手动更新链接的文件数：1。')
    expect(moveToastMessage('团队', 0, 1, 'zh-CN')).toBe('已移动到“团队”。需要手动更新链接的文件数：1。')
  })

  it('localizes known filename errors and preserves unknown backend details', () => {
    expect(renameErrorMessage('A file with that name already exists', 'zh-CN')).toBe('已存在同名文件。')
    expect(renameErrorMessage('Invalid filename', 'zh-CN')).not.toMatch(/Invalid|note/)
    expect(renameErrorMessage(new Error('failure'), 'zh-CN')).not.toMatch(/failure|note/)
    expect(moveDocumentErrorMessage('', 'zh-CN')).toBe('无法移动文件，请重试。')
    expect(moveDocumentErrorMessage('backend detail', 'zh-CN')).toBe('backend detail')
  })
})
