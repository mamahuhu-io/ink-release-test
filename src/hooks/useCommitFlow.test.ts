import { apiTarget, createDeferred, modifiedFile, resetCommitFlowTestMocks, testAuthorIdentity } from './commitFlowTestFixtures'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useCommitFlow } from './useCommitFlow'

const { streamAiModelMock } = vi.hoisted(() => ({
  streamAiModelMock: vi.fn(),
}))
const mockInvokeFn = vi.fn()
const mockTrackEvent = vi.fn()

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (command: string, args: Record<string, unknown>) => mockInvokeFn(command, args),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (command: string, args: Record<string, unknown>) => mockInvokeFn(command, args),
}))

vi.mock('../lib/telemetry', () => ({
  trackEvent: (event: string, properties?: Record<string, unknown>) => mockTrackEvent(event, properties),
}))

vi.mock('../utils/streamAiModel', () => ({
  streamAiModel: streamAiModelMock,
}))

const gitAuthorIdentityCallCount = () => (
  mockInvokeFn.mock.calls.filter(([command]) => command === 'git_author_identity').length
)

describe('useCommitFlow', () => {
  let savePending: vi.Mock
  let loadModifiedFiles: vi.Mock
  let loadModifiedFilesForDocumentRootPath: vi.Mock
  let resolveRemoteStatusForDocumentRootPath: vi.Mock
  let setToastMessage: vi.Mock
  let onPushRejected: vi.Mock

  beforeEach(() => {
    savePending = vi.fn().mockResolvedValue(undefined)
    loadModifiedFiles = vi.fn().mockResolvedValue(undefined)
    loadModifiedFilesForDocumentRootPath = vi.fn().mockResolvedValue([{ path: '/vault/a.md', relativePath: 'a.md', status: 'modified' }])
    resolveRemoteStatusForDocumentRootPath = vi.fn().mockResolvedValue({ branch: 'main', ahead: 0, behind: 0, hasRemote: true })
    setToastMessage = vi.fn()
    onPushRejected = vi.fn()
    resetCommitFlowTestMocks({ mockTrackEvent, mockInvokeFn, streamAiModelMock })
  })

  function renderCommitFlow(overrides: Partial<Parameters<typeof useCommitFlow>[0]> = {}) {
    return renderHook(() => useCommitFlow({
      savePending,
      loadModifiedFiles,
      loadModifiedFilesForDocumentRootPath,
      resolveRemoteStatusForDocumentRootPath,
      setToastMessage,
      onPushRejected,
      documentRootPath: '/vault',
      ...overrides,
    }))
  }

  it('openCommitDialog saves pending, refreshes files, and sets local mode when no remote exists', async () => {
    resolveRemoteStatusForDocumentRootPath.mockResolvedValueOnce({ branch: 'main', ahead: 0, behind: 0, hasRemote: false })
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.openCommitDialog()
    })

    expect(savePending).toHaveBeenCalledTimes(1)
    expect(loadModifiedFiles).toHaveBeenCalledTimes(1)
    expect(resolveRemoteStatusForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(result.current.showCommitDialog).toBe(true)
    expect(result.current.commitMode).toBe('local')
    expect(result.current.isOpeningCommitDialog).toBe(false)
  })

  it('shows opening state and ignores duplicate dialog opens while preparing', async () => {
    const pendingSave = createDeferred<void>()
    savePending.mockReturnValueOnce(pendingSave.promise)
    const { result } = renderCommitFlow()
    let openPromise = Promise.resolve()

    act(() => {
      openPromise = result.current.openCommitDialog()
      void result.current.openCommitDialog()
    })

    expect(result.current.isOpeningCommitDialog).toBe(true)
    expect(savePending).toHaveBeenCalledTimes(1)

    await act(async () => {
      pendingSave.resolve(undefined)
      await openPromise
    })

    expect(loadModifiedFiles).toHaveBeenCalledTimes(1)
    expect(result.current.showCommitDialog).toBe(true)
    expect(result.current.isOpeningCommitDialog).toBe(false)
  })

  it('opens the commit dialog before delayed author identity resolves', async () => {
    const pendingIdentity = createDeferred<typeof testAuthorIdentity>()
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_author_identity') return pendingIdentity.promise
      throw new Error(`Unexpected command: ${command}`)
    })
    const { result } = renderCommitFlow()
    let openPromise = Promise.resolve()

    act(() => {
      openPromise = result.current.openCommitDialog()
    })

    await waitFor(() => expect(result.current.showCommitDialog).toBe(true))
    expect(result.current.isOpeningCommitDialog).toBe(false)
    expect(result.current.authorIdentity).toBeNull()
    expect(gitAuthorIdentityCallCount()).toBe(1)

    await act(async () => {
      pendingIdentity.resolve(testAuthorIdentity)
      await openPromise
    })

    await waitFor(() => expect(result.current.authorIdentity).toEqual(testAuthorIdentity))
  })

  it('reuses the loaded author identity when reopening the same document root dialog', async () => {
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.openCommitDialog()
    })
    await waitFor(() => expect(result.current.authorIdentity).toEqual(testAuthorIdentity))

    act(() => {
      result.current.closeCommitDialog()
    })
    await act(async () => {
      await result.current.openCommitDialog()
    })

    expect(result.current.showCommitDialog).toBe(true)
    expect(result.current.authorIdentity).toEqual(testAuthorIdentity)
    expect(gitAuthorIdentityCallCount()).toBe(1)
  })

  it('ignores stale author identity responses after the dialog switches document roots', async () => {
    const documentRootAIdentity = {
      ...testAuthorIdentity,
      email: 'a@example.com',
      name: 'Vault A',
    }
    const documentRootBIdentity = {
      ...testAuthorIdentity,
      email: 'b@example.com',
      name: 'Vault B',
    }
    const pendingDocumentRootAIdentity = createDeferred<typeof testAuthorIdentity>()
    mockInvokeFn.mockImplementation((command: string, args?: Record<string, unknown>) => {
      if (command !== 'git_author_identity') throw new Error(`Unexpected command: ${command}`)
      return args?.documentRootPath === '/vault-a'
        ? pendingDocumentRootAIdentity.promise
        : Promise.resolve(documentRootBIdentity)
    })
    const props = {
      manualDocumentRootPath: '/vault-a',
    }
    const { result, rerender } = renderHook(
      ({ manualDocumentRootPath }) => useCommitFlow({
        savePending,
        loadModifiedFiles,
        loadModifiedFilesForDocumentRootPath,
        resolveRemoteStatusForDocumentRootPath,
        setToastMessage,
        onPushRejected,
        manualDocumentRootPath,
        documentRootPath: '/vault',
      }),
      { initialProps: props },
    )

    await act(async () => {
      await result.current.openCommitDialog()
    })
    expect(result.current.showCommitDialog).toBe(true)
    expect(result.current.authorIdentity).toBeNull()

    rerender({ manualDocumentRootPath: '/vault-b' })
    await waitFor(() => expect(result.current.authorIdentity).toEqual(documentRootBIdentity))

    await act(async () => {
      pendingDocumentRootAIdentity.resolve(documentRootAIdentity)
      await pendingDocumentRootAIdentity.promise
    })

    expect(result.current.authorIdentity).toEqual(documentRootBIdentity)
  })

  it('clears opening state and reports recovery when dialog preparation fails', async () => {
    loadModifiedFiles.mockRejectedValueOnce(new Error('status unavailable'))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.openCommitDialog()
    })

    expect(result.current.showCommitDialog).toBe(false)
    expect(result.current.isOpeningCommitDialog).toBe(false)
    expect(setToastMessage).toHaveBeenCalledWith('Commit dialog failed: status unavailable')
    consoleSpy.mockRestore()
  })

  it('handleCommitPush commits and pushes when a remote is configured', async () => {
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.handleCommitPush('test message')
    })

    expect(savePending).toHaveBeenCalled()
    expect(mockInvokeFn).toHaveBeenNthCalledWith(1, 'git_commit', { documentRootPath: '/vault', message: 'test message' })
    expect(mockInvokeFn).toHaveBeenNthCalledWith(2, 'git_push', { documentRootPath: '/vault' })
    expect(setToastMessage).toHaveBeenCalledWith('Committed and pushed')
    expect(loadModifiedFiles).toHaveBeenCalled()
    expect(resolveRemoteStatusForDocumentRootPath).toHaveBeenCalledTimes(2)
    expect(mockTrackEvent).toHaveBeenCalledWith('commit_made', undefined)
    expect(result.current.showCommitDialog).toBe(false)
  })

  it('generateCommitMessageForDialog prefills an editable draft without committing', async () => {
    loadModifiedFilesForDocumentRootPath.mockResolvedValueOnce([
      modifiedFile('docs/a.md'),
      modifiedFile('docs/b.md'),
      modifiedFile('docs/c.md'),
      modifiedFile('docs/d.md'),
    ])
    const { result } = renderCommitFlow({ aiFeaturesEnabled: false })
    let draft = ''

    await act(async () => {
      draft = await result.current.generateCommitMessageForDialog()
    })

    expect(draft).toBe('Update 4 files in docs')
    expect(savePending).toHaveBeenCalledTimes(1)
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault', { includeStats: true })
    expect(result.current.generatedCommitMessage).toBe('Update 4 files in docs')
    expect(result.current.generatedCommitMessageKey).toBe(1)
    expect(result.current.isGeneratingCommitMessage).toBe(false)
    expect(setToastMessage).toHaveBeenCalledWith('Drafted commit message from changed files')
    expect(mockTrackEvent).toHaveBeenCalledWith('commit_message_generated', {
      ai_attempted: 0,
      file_count: 4,
      source: 'fallback',
    })
    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_commit', expect.anything())
  })

  it('openCommitDialogWithGeneratedMessage opens the dialog and inserts a draft', async () => {
    const { result } = renderCommitFlow({ aiFeaturesEnabled: false })

    await act(async () => {
      await result.current.openCommitDialogWithGeneratedMessage()
    })

    expect(result.current.showCommitDialog).toBe(true)
    expect(result.current.generatedCommitMessage).toBe('Update a')
    expect(result.current.generatedCommitMessageKey).toBe(1)
    expect(loadModifiedFiles).toHaveBeenCalledTimes(1)
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault', { includeStats: true })
  })

  it('generateCommitMessageForDialog reports when there are no changed files', async () => {
    loadModifiedFilesForDocumentRootPath.mockResolvedValueOnce([])
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.generateCommitMessageForDialog()
    })

    expect(result.current.generatedCommitMessage).toBe('')
    expect(result.current.generatedCommitMessageKey).toBe(0)
    expect(setToastMessage).toHaveBeenCalledWith('No changed files to summarize')
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  it('runAutomaticCheckpoint saves pending first and uses the deterministic automatic message', async () => {
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.runAutomaticCheckpoint({ savePendingBeforeCommit: true })
    })

    expect(savePending).toHaveBeenCalledTimes(1)
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(mockInvokeFn).toHaveBeenNthCalledWith(1, 'git_commit', { documentRootPath: '/vault', message: 'Updated 1 file' })
    expect(mockInvokeFn).toHaveBeenNthCalledWith(2, 'git_push', { documentRootPath: '/vault' })
    expect(setToastMessage).toHaveBeenCalledWith('Committed and pushed')
  })

  it('runAutomaticCheckpoint uses an AI draft when AutoGit AI commit messages are enabled', async () => {
    loadModifiedFilesForDocumentRootPath.mockResolvedValueOnce([
      modifiedFile('essays/old.md'),
    ])
    streamAiModelMock.mockImplementation(async ({ callbacks }) => {
      callbacks.onText('Use date casing in old essays')
      callbacks.onDone()
    })
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.resolve('[main abc1234] test commit')
      if (command === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed to remote' })
      if (command === 'get_file_diff') return Promise.resolve('-Date: 2026-07-02\n+date: 2026-07-02')
      throw new Error(`Unexpected command: ${command}`)
    })
    const { result } = renderCommitFlow({
      aiFeaturesEnabled: true,
      autoGitAiCommitMessagesEnabled: true,
      commitMessageTarget: apiTarget,
      commitMessageTargetReady: true,
    })

    await act(async () => {
      await result.current.runAutomaticCheckpoint({ savePendingBeforeCommit: true })
    })

    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault', { includeStats: true })
    expect(mockInvokeFn).toHaveBeenCalledWith('get_file_diff', {
      filePath: '/vault/essays/old.md',
      documentRootPath: '/vault',
    })
    expect(streamAiModelMock.mock.calls[0][0].message).toContain('Diff excerpts')
    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit', {
      documentRootPath: '/vault',
      message: 'Use date casing in old essays',
    })
    expect(mockTrackEvent).toHaveBeenCalledWith('commit_message_generated', {
      ai_attempted: 1,
      file_count: 1,
      source: 'ai_model',
      surface: 'autogit',
    })
  })

  it('runAutomaticCheckpoint treats commit failures as handled after showing recovery feedback', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.reject(new Error('Author identity unknown'))
      throw new Error(`Unexpected command: ${command}`)
    })
    const { result } = renderCommitFlow()
    let didHandleCheckpoint = false

    await act(async () => {
      didHandleCheckpoint = await result.current.runAutomaticCheckpoint()
    })

    expect(didHandleCheckpoint).toBe(true)
    expect(setToastMessage).toHaveBeenCalledWith(
      'Set a Git author before AutoGit can commit. Run git config --global user.name "Your Name" and git config --global user.email you@example.com.',
    )
    consoleSpy.mockRestore()
  })

  it('runAutomaticCheckpoint commits and pushes all active repositories', async () => {
    const resolveRemoteStatusForDocumentRootPath = vi.fn().mockResolvedValue({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
    })
    const loadModifiedFilesForDocumentRootPath = vi.fn((documentRootPath: string) => Promise.resolve([{
      path: `${documentRootPath}/note.md`,
      relativePath: 'note.md',
      status: 'modified',
    }]))
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.resolve('[main abc1234] test commit')
      if (command === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed to remote' })
      throw new Error(`Unexpected command: ${command}`)
    })

    const { result } = renderCommitFlow({
      automaticDocumentRootPaths: ['/vault', '/work'],
      loadModifiedFilesForDocumentRootPath,
      resolveRemoteStatusForDocumentRootPath,
    })

    await act(async () => {
      await result.current.runAutomaticCheckpoint()
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit', { documentRootPath: '/vault', message: 'Updated 1 file' })
    expect(mockInvokeFn).toHaveBeenCalledWith('git_push', { documentRootPath: '/vault' })
    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit', { documentRootPath: '/work', message: 'Updated 1 file' })
    expect(mockInvokeFn).toHaveBeenCalledWith('git_push', { documentRootPath: '/work' })
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/work')
    expect(resolveRemoteStatusForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(resolveRemoteStatusForDocumentRootPath).toHaveBeenCalledWith('/work')
    expect(loadModifiedFiles).toHaveBeenCalled()
    expect(setToastMessage).toHaveBeenCalledWith('AutoGit checkpointed 2 repositories')
  })

  it('runAutomaticCheckpoint treats multi-repository commit failures as handled', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const loadModifiedFilesForDocumentRootPath = vi.fn((documentRootPath: string) => Promise.resolve([{
      path: `${documentRootPath}/note.md`,
      relativePath: 'note.md',
      status: 'modified',
    }]))
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.reject(new Error('Please tell me who you are'))
      throw new Error(`Unexpected command: ${command}`)
    })

    const { result } = renderCommitFlow({
      automaticDocumentRootPaths: ['/vault', '/work'],
      loadModifiedFilesForDocumentRootPath,
    })
    let didHandleCheckpoint = false

    await act(async () => {
      didHandleCheckpoint = await result.current.runAutomaticCheckpoint()
    })

    expect(didHandleCheckpoint).toBe(true)
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/work')
    expect(setToastMessage).toHaveBeenCalledWith(
      'Set a Git author before AutoGit can commit. Run git config --global user.name "Your Name" and git config --global user.email you@example.com.',
    )
    consoleSpy.mockRestore()
  })

  it('runAutomaticCheckpoint retries push-only when local commits are already ahead', async () => {
    resolveRemoteStatusForDocumentRootPath.mockResolvedValue({ branch: 'main', ahead: 2, behind: 0, hasRemote: true })
    loadModifiedFilesForDocumentRootPath.mockResolvedValue([])
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed to remote' })
      throw new Error(`Unexpected command: ${command}`)
    })

    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.runAutomaticCheckpoint()
    })

    expect(loadModifiedFilesForDocumentRootPath).toHaveBeenCalledWith('/vault')
    expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    expect(mockInvokeFn).toHaveBeenNthCalledWith(1, 'git_push', { documentRootPath: '/vault' })
    expect(setToastMessage).toHaveBeenCalledWith('Pushed committed changes')
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  it('runAutomaticCheckpoint reports when there is nothing to commit or push', async () => {
    loadModifiedFilesForDocumentRootPath.mockResolvedValue([])

    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.runAutomaticCheckpoint()
    })

    expect(setToastMessage).toHaveBeenCalledWith('Nothing to commit or push')
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  it('handleCommitPush commits locally and skips push when no remote is configured', async () => {
    resolveRemoteStatusForDocumentRootPath.mockResolvedValue({ branch: 'main', ahead: 0, behind: 0, hasRemote: false })
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.resolve('[main abc1234] test message')
      throw new Error(`Unexpected command: ${command}`)
    })
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.handleCommitPush('test message')
    })

    expect(mockInvokeFn).toHaveBeenCalledTimes(1)
    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit', { documentRootPath: '/vault', message: 'test message' })
    expect(setToastMessage).toHaveBeenCalledWith('Committed locally (no remote configured)')
    expect(onPushRejected).not.toHaveBeenCalled()
  })

  it('handleCommitPush uses the selected manual repository', async () => {
    const resolveRemoteStatusForDocumentRootPath = vi.fn().mockResolvedValue({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
    })
    const { result } = renderCommitFlow({
      manualDocumentRootPath: '/work',
      resolveRemoteStatusForDocumentRootPath,
    })

    await act(async () => {
      await result.current.handleCommitPush('test message')
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit', { documentRootPath: '/work', message: 'test message' })
    expect(mockInvokeFn).toHaveBeenCalledWith('git_push', { documentRootPath: '/work' })
    expect(resolveRemoteStatusForDocumentRootPath).toHaveBeenCalledWith('/work')
  })

  it('refreshes dialog mode when the selected manual repository changes', async () => {
    const resolveRemoteStatusForDocumentRootPath = vi.fn((documentRootPath: string) => Promise.resolve({
      branch: 'main',
      ahead: 0,
      behind: 0,
      hasRemote: documentRootPath !== '/local',
    }))
    const { result, rerender } = renderHook(
      ({ manualDocumentRootPath }) => useCommitFlow({
        savePending,
        loadModifiedFiles,
        loadModifiedFilesForDocumentRootPath,
        resolveRemoteStatusForDocumentRootPath,
        setToastMessage,
        onPushRejected,
        documentRootPath: '/vault',
        manualDocumentRootPath,
      }),
      { initialProps: { manualDocumentRootPath: '/work' } },
    )

    await act(async () => {
      await result.current.openCommitDialog()
    })
    expect(result.current.commitMode).toBe('push')

    rerender({ manualDocumentRootPath: '/local' })
    await waitFor(() => expect(result.current.commitMode).toBe('local'))
  })

  it('handleCommitPush calls onPushRejected when push is rejected', async () => {
    mockInvokeFn.mockImplementation((command: string) => {
      if (command === 'git_commit') return Promise.resolve('[main abc1234] test message')
      if (command === 'git_push') return Promise.resolve({ status: 'rejected', message: 'Push rejected' })
      throw new Error(`Unexpected command: ${command}`)
    })
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.handleCommitPush('test message')
    })

    expect(onPushRejected).toHaveBeenCalledTimes(1)
    expect(setToastMessage).toHaveBeenCalledWith(expect.stringContaining('push rejected'))
  })

  it('handleCommitPush shows error toast on failure', async () => {
    mockInvokeFn.mockImplementation(() => Promise.reject(new Error('push failed')))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.handleCommitPush('test')
    })

    expect(setToastMessage).toHaveBeenCalledWith('Commit failed: push failed')
    consoleSpy.mockRestore()
  })

  it('closeCommitDialog closes the dialog', async () => {
    const { result } = renderCommitFlow()

    await act(async () => {
      await result.current.openCommitDialog()
    })
    expect(result.current.showCommitDialog).toBe(true)

    act(() => {
      result.current.closeCommitDialog()
    })
    expect(result.current.showCommitDialog).toBe(false)
  })
})
