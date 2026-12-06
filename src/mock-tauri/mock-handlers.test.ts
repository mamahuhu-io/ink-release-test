import { localizedStreamErrorMessage } from '../lib/localizedStreamError'
import { translate } from '../lib/i18n'
import { describe, expect, it } from 'vitest'
import { mockHandlers } from './mock-handlers'
import { mockInvoke } from './browser'

describe('mockHandlers git remote state', () => {
  it('rejects the retired starter download without creating a document folder', async () => {
    const targetPath = '/mock/documents/retired-starter-download'
    await expect(mockInvoke('clone_starter_repository', { targetPath }))
      .rejects.toThrow('No mock handler for command: clone_starter_repository')
  })

  it('rejects the retired implicit YAML-title synchronization command', async () => {
    await expect(mockInvoke('sync_note_title', { path: '/chosen/document.md' }))
      .rejects.toThrow('No mock handler for command: sync_note_title')
  })

  it('does not expose an implicit default directory command', () => {
    expect(mockHandlers).not.toHaveProperty('get_default_vault_path')
  })

  it('keeps new document folders local-only until a remote is added', () => {
    const documentRootPath = '/Users/mock/Documents/Getting Started Test'

    expect(mockHandlers.create_document_folder({ targetPath: documentRootPath })).toBe(documentRootPath)
    expect(mockHandlers.git_remote_status({ documentRootPath: documentRootPath }).hasRemote).toBe(false)

    expect(
      mockHandlers.git_add_remote({
        request: {
          repositoryPath: documentRootPath,
          remoteUrl: 'https://example.com/starter.git',
        },
      }).status,
    ).toBe('connected')

    expect(mockHandlers.git_remote_status({ documentRootPath: documentRootPath }).hasRemote).toBe(true)
  })

  it('starts empty document roots without a remote and keeps cloned document roots remote-backed', () => {
    const emptyDocumentRootPath = '/Users/mock/Documents/Local Vault'
    const clonedDocumentRootPath = '/Users/mock/Documents/Cloned Vault'

    expect(mockHandlers.create_document_folder({ targetPath: emptyDocumentRootPath })).toBe(emptyDocumentRootPath)
    expect(mockHandlers.git_remote_status({ documentRootPath: emptyDocumentRootPath }).hasRemote).toBe(false)

    expect(mockHandlers.clone_git_repo({ url: 'https://example.com/repo.git', localPath: clonedDocumentRootPath })).toContain(clonedDocumentRootPath)
    expect(mockHandlers.git_remote_status({ documentRootPath: clonedDocumentRootPath }).hasRemote).toBe(true)
    expect(mockHandlers.git_remote_status({ documentRootPath: emptyDocumentRootPath }).hasRemote).toBe(false)
  })
})

it.each(['en', 'zh-CN'] as const)('uses the current localized native connection result in browser mode for %s', locale => {
  const documentRootPath = `/mock/documents/connection-copy/${locale}`
  const result = mockHandlers.git_add_remote({ request: { repositoryPath: documentRootPath, remoteUrl: 'https://example.test/project.git' } })
  expect(result.status).toBe('connected')
  expect(mockHandlers.git_remote_status({ documentRootPath }).hasRemote).toBe(true)
  expect(localizedStreamErrorMessage({ message: result.message, locale })).toBe(translate(locale, 'git.connect.connectedTracking', { branch: 'origin/main' }))
})
