import { beforeEach, describe, expect, it, vi } from 'vitest'

async function loadHandlers() {
  vi.resetModules()
  return import('./mock-handlers')
}

describe('mockHandlers additional coverage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns entry fallbacks, file history, diffs, and empty search results for empty queries', async () => {
    const { mockHandlers } = await loadHandlers()

    expect(mockHandlers.read_file_entry({ path: '/missing.md' })).toEqual(
      expect.objectContaining({
        path: '/missing.md',
        title: 'Unknown',
        filename: 'unknown.md',
      }),
    )

    expect(mockHandlers.get_file_history({ filePath: '/vault/notes/strategy.md' })).toEqual(expect.arrayContaining([
      expect.objectContaining({
        shortHash: 'a1b2c3d',
        message: 'Update strategy with latest changes',
      }),
      expect.objectContaining({
        shortHash: 'm0n1o2p',
        message: 'Create strategy',
      }),
    ]))

    expect(mockHandlers.get_file_diff({ filePath: '/vault/old-draft.md' })).toContain('deleted file mode 100644')
    expect(mockHandlers.get_file_diff_at_commit({
      filePath: '/vault/notes/strategy.md',
      commitHash: 'abcdef1234567890',
    })).toContain('Updated paragraph at commit abcdef1.')

    expect(mockHandlers.search_document_files({ query: '', mode: 'title' })).toEqual({
      results: [],
      elapsed_ms: 0,
      query: '',
      mode: 'title',
    })
  })

  it('renames a filename successfully and rewrites wikilinks that target the old path stem', async () => {
    const { mockHandlers } = await loadHandlers()
    const documentRootPath = '/Users/mock/Test Vault'
    const sourcePath = `${documentRootPath}/meeting-notes.md`
    const backlinkPath = `${documentRootPath}/backlinks.md`

    mockHandlers.save_document_source({
      path: sourcePath,
      content: '# Meeting Notes',
    })
    mockHandlers.save_document_source({
      path: backlinkPath,
      content: 'Links: [[meeting-notes]] and [[Meeting Notes|alias]].',
    })

    expect(mockHandlers.rename_document_filename({
      document_root_path: documentRootPath,
      old_path: sourcePath,
      new_filename_stem: 'weekly-notes',
    })).toEqual({
      new_path: `${documentRootPath}/weekly-notes.md`,
      updated_files: 1,
      failed_updates: 0,
    })

    const content = new Map(Object.entries(mockHandlers.get_all_content()))
    expect(content.get(`${documentRootPath}/weekly-notes.md`)).toBe('# Meeting Notes')
    expect(content.get(backlinkPath)).toBe('Links: [[weekly-notes]] and [[Meeting Notes|alias]].')
  })

  it('moves a note into another workspace without rewriting links that still use the same relative path', async () => {
    const { mockHandlers } = await loadHandlers()
    const sourceDocumentRootPath = '/Users/mock/Personal Vault'
    const destinationDocumentRootPath = '/Users/mock/Team Vault'
    const sourcePath = `${sourceDocumentRootPath}/areas/weekly-review.md`
    const backlinkPath = `${sourceDocumentRootPath}/backlinks.md`

    mockHandlers.save_document_source({
      path: sourcePath,
      content: '# Weekly Review',
    })
    mockHandlers.save_document_source({
      path: backlinkPath,
      content: 'Links: [[areas/weekly-review]] and [[Weekly Review|alias]].',
    })

    expect(mockHandlers.move_document_to_root({
      source_document_root_path: sourceDocumentRootPath,
      destination_document_root_path: destinationDocumentRootPath,
      old_path: sourcePath,
    })).toEqual({
      new_path: `${destinationDocumentRootPath}/areas/weekly-review.md`,
      updated_files: 0,
      failed_updates: 0,
    })

    const content = new Map(Object.entries(mockHandlers.get_all_content()))
    expect(content.get(`${destinationDocumentRootPath}/areas/weekly-review.md`)).toBe('# Weekly Review')
    expect(content.get(backlinkPath)).toBe('Links: [[areas/weekly-review]] and [[Weekly Review|alias]].')
  })

  it('tracks remote state through create, clone, and add-remote flows', async () => {
    const { mockHandlers } = await loadHandlers()
    const emptyDocumentRootPath = '/Users/mock/Documents/Brand New Vault'
    const clonedDocumentRootPath = '/Users/mock/Documents/Cloned Vault'

    expect(mockHandlers.git_remote_status({ documentRootPath: emptyDocumentRootPath })).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
    })

    expect(mockHandlers.create_document_folder({ targetPath: emptyDocumentRootPath })).toBe(emptyDocumentRootPath)
    expect(mockHandlers.git_remote_status({ documentRootPath: emptyDocumentRootPath })).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: false,
    })

    expect(mockHandlers.git_add_remote({
      request: { repositoryPath: emptyDocumentRootPath, remoteUrl: 'https://example.test/repo.git' },
    })).toEqual({
      status: 'connected',
      message: 'ink:i18n-error:{"key":"git.connect.connectedTracking","values":{"branch":"origin/main"}}',
    })
    expect(mockHandlers.git_remote_status({ documentRootPath: emptyDocumentRootPath })).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
    })

    expect(mockHandlers.clone_git_repo({
      url: 'https://example.test/repo.git',
      local_path: clonedDocumentRootPath,
    })).toBe(`Cloned to ${clonedDocumentRootPath}`)
    expect(mockHandlers.git_remote_status({ documentRootPath: clonedDocumentRootPath })).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
    })
  })

  it('omits retired last-root commands and inbox preference', async () => {
    const { mockHandlers } = await loadHandlers()

    expect(mockHandlers).not.toHaveProperty('get_last_vault_path')
    expect(mockHandlers).not.toHaveProperty('set_last_vault_path')
    expect(mockHandlers.get_settings()).not.toHaveProperty('auto_advance_inbox_after_organize')
  })

  it('reports document-root existence and restores AI guidance state', async () => {
    const { mockHandlers } = await loadHandlers()


    expect(mockHandlers.check_document_root_exists({ path: '/tmp/demo-documents-copy' })).toBe(true)
    expect(mockHandlers.check_document_root_exists({ path: '/tmp/random-vault' })).toBe(false)

    expect(mockHandlers.get_ai_guidance_status()).toEqual({
      agents_state: 'managed',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: false,
    })
    expect(mockHandlers.restore_ai_guidance()).toEqual({
      agents_state: 'managed',
      claude_state: 'managed',
      gemini_state: 'managed',
      can_restore: false,
    })
  })

  it('does not expose retired metadata mutation commands', async () => {
    const { mockHandlers } = await loadHandlers()
    expect(mockHandlers).not.toHaveProperty('repair_vault')
    expect(mockHandlers).not.toHaveProperty('migrate_is_a_to_type')
  })

  it('persists theme mode through the mock settings backend', async () => {
    const { mockHandlers } = await loadHandlers()
    const settings = mockHandlers.get_settings()

    mockHandlers.save_settings({
      settings: {
        ...settings,
        theme_mode: 'dark',
      },
    })

    expect(mockHandlers.get_settings()).toEqual(expect.objectContaining({
      theme_mode: 'dark',
    }))
  })

  it('surfaces the simple command handlers for git, conflicts, trash, and telemetry', async () => {
    const { mockHandlers } = await loadHandlers()

    expect(mockHandlers.git_pull()).toEqual({
      status: 'up_to_date',
      message: 'Already up to date',
      updatedFiles: [],
      conflictFiles: [],
    })
    expect(mockHandlers.git_push()).toEqual({
      status: 'ok',
      message: 'Pushed to remote',
    })
    expect(mockHandlers.get_conflict_files()).toEqual([])
    expect(mockHandlers.get_conflict_mode()).toBe('none')
    expect(mockHandlers.delete_document({ path: '/vault/trash/me.md' })).toBe('/vault/trash/me.md')
    expect(mockHandlers.batch_delete_documents({ paths: ['/a.md', '/b.md'] })).toEqual(['/a.md', '/b.md'])
    for (const command of ['batch_trash_notes', 'batch_archive_documents', 'clone_repo', 'purge_trash', 'empty_trash', 'check_claude_cli', 'stream_claude_chat']) {
      expect(mockHandlers).not.toHaveProperty(command)
    }
    expect(mockHandlers.register_mcp_tools()).toBe('registered')
    expect(mockHandlers.check_mcp_status()).toBe('installed')
    expect(mockHandlers.copy_text_to_clipboard()).toBeNull()
    expect(mockHandlers.read_text_from_clipboard()).toBe('')
    expect(mockHandlers.reinit_telemetry()).toBeNull()
    expect(mockHandlers.stream_ai_agent()).toBeNull()
  })
})
