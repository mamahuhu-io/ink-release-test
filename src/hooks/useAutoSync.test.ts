import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useAutoSync } from './useAutoSync'
import type { GitPullResult } from '../types'

const mockInvokeFn = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mockInvokeFn(...args),
}))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (...args: unknown[]) => mockInvokeFn(...args),
}))

const MOCK_COMMIT_INFO = { shortHash: 'a1b2c3d', commitUrl: 'https://github.com/owner/repo/commit/abc' }

function upToDate(): GitPullResult {
  return { status: 'up_to_date', message: 'Already up to date', updatedFiles: [], conflictFiles: [] }
}

function updated(files: string[]): GitPullResult {
  return { status: 'updated', message: `${files.length} file(s) updated`, updatedFiles: files, conflictFiles: [] }
}

function conflict(files: string[]): GitPullResult {
  return { status: 'conflict', message: `Merge conflict in ${files.length} file(s)`, updatedFiles: [], conflictFiles: files }
}

function commandCalls(command: string) {
  return mockInvokeFn.mock.calls.filter((call: unknown[]) => call[0] === command)
}

describe('useAutoSync', () => {
  const onDocumentRootUpdated = vi.fn()
  const onConflict = vi.fn()
  const onToast = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'git_remote_status') return Promise.resolve({ branch: 'main', ahead: 0, behind: 0, hasRemote: true })
      return Promise.resolve(upToDate())
    })
  })

  function renderSync(intervalMinutes: number | null = 5, enabled = true, documentRootPaths?: string[]) {
    return renderHook(() =>
      useAutoSync({
        enabled,
        documentRootPath: '/Users/example/Ink',
        documentRootPaths,
        intervalMinutes,
        onDocumentRootUpdated,
        onConflict,
        onToast,
      }),
    )
  }

  it('pulls on mount (app launch)', async () => {
    renderSync()
    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
    })
  })

  it('pulls all active repositories on mount', async () => {
    renderSync(5, true, ['/Users/example/Ink', '/Users/luca/Work'])

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/luca/Work' })
    })
  })

  it('preserves upstream metadata from remote status refreshes', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'git_remote_status') {
        return Promise.resolve({
          branch: 'feature/sync-upstream',
          ahead: 0,
          behind: 0,
          hasRemote: true,
          hasUpstream: false,
          upstream: null,
        })
      }
      return Promise.resolve(upToDate())
    })

    const { result } = renderSync()

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_remote_status', { documentRootPath: '/Users/example/Ink' })
      expect(result.current.remoteStatus).toMatchObject({
        branch: 'feature/sync-upstream',
        hasRemote: true,
        hasUpstream: false,
        upstream: null,
      })
    })
  })

  it('dedupes automatic mount, focus, and interval remote-status refreshes within cooldown', async () => {
    const now = vi.spyOn(Date, 'now')
    let clock = 1_000_000
    now.mockImplementation(() => clock)

    try {
      renderSync(0.001, true, ['/Users/example/Ink', '/Users/luca/Work'])

      await waitFor(() => {
        expect(commandCalls('git_pull')).toHaveLength(2)
        expect(commandCalls('git_remote_status')).toHaveLength(2)
      })

      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(commandCalls('git_remote_status')).toHaveLength(2)

      mockInvokeFn.mockClear()
      clock += 5_000

      await act(async () => {
        window.dispatchEvent(new Event('focus'))
        await new Promise(resolve => setTimeout(resolve, 100))
      })

      expect(commandCalls('git_pull')).toHaveLength(0)
      expect(commandCalls('git_remote_status')).toHaveLength(0)
    } finally {
      now.mockRestore()
    }
  })

  it('does not call git operations when disabled', async () => {
    const { result } = renderSync(5, false)

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_remote_status', { documentRootPath: '/Users/example/Ink' })

    act(() => {
      result.current.triggerSync()
      result.current.pullAndPush()
      window.dispatchEvent(new Event('focus'))
    })

    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_push', { documentRootPath: '/Users/example/Ink' })
  })

  it('sets syncStatus to idle after up_to_date pull', async () => {
    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
      expect(result.current.lastSyncTime).not.toBeNull()
    })
  })

  it('calls onDocumentRootUpdated and onToast when pull has updates', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(updated(['note.md', 'project/plan.md']))
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(onDocumentRootUpdated).toHaveBeenCalledWith(['note.md', 'project/plan.md'], '/Users/example/Ink')
      expect(onToast).toHaveBeenCalledWith('Pulled 2 update(s) from remote')
      expect(result.current.syncStatus).toBe('idle')
    })
  })

  it('waits for repository refresh before showing the updated toast', async () => {
    let releaseDocumentRootRefresh: (() => void) | null = null
    const asyncDocumentRootRefresh = vi.fn(() => new Promise<void>((resolve) => {
      releaseDocumentRootRefresh = resolve
    }))

    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(updated(['note.md']))
    })

    renderHook(() =>
      useAutoSync({
        documentRootPath: '/Users/example/Ink',
        intervalMinutes: 5,
        onDocumentRootUpdated: asyncDocumentRootRefresh,
        onConflict,
        onToast,
      }),
    )

    await waitFor(() => {
      expect(asyncDocumentRootRefresh).toHaveBeenCalledWith(['note.md'], '/Users/example/Ink')
    })
    expect(onToast).not.toHaveBeenCalledWith('Pulled 1 update(s) from remote')

    await act(async () => {
      releaseDocumentRootRefresh?.()
    })

    await waitFor(() => {
      expect(onToast).toHaveBeenCalledWith('Pulled 1 update(s) from remote')
    })
  })

  it('calls onConflict and sets conflict status when pull has conflicts', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(conflict(['note.md']))
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(onConflict).toHaveBeenCalledWith(['note.md'])
      expect(result.current.syncStatus).toBe('conflict')
      expect(result.current.conflictFiles).toEqual(['note.md'])
    })
  })

  it('sets error status when pull fails', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(null)
      return Promise.reject(new Error('Network error'))
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('error')
    })
  })

  it('pulls on window focus after cooldown expires', async () => {
    const now = vi.spyOn(Date, 'now')
    let clock = 1000
    now.mockImplementation(() => clock)

    renderSync()
    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
    })

    // Focus within cooldown — should NOT trigger pull
    mockInvokeFn.mockClear()
    clock += 5_000 // only 5s later
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    const pullCalls = mockInvokeFn.mock.calls.filter((c: unknown[]) => c[0] === 'git_pull')
    expect(pullCalls).toHaveLength(0)

    // Focus after cooldown — should trigger pull
    clock += 30_000 // 30s later
    await act(async () => { window.dispatchEvent(new Event('focus')) })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
    })

    now.mockRestore()
  })

  it('triggerSync allows manual pull', async () => {
    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    mockInvokeFn.mockClear()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(updated(['note.md']))
    })

    await act(async () => {
      result.current.triggerSync()
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(onToast).toHaveBeenCalledWith('Pulled 1 update(s) from remote')
    })
  })

  it('handles no_remote status silently', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(null)
      return Promise.resolve({
        status: 'no_remote', message: 'No remote configured', updatedFiles: [], conflictFiles: [],
      })
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
      expect(onDocumentRootUpdated).not.toHaveBeenCalled()
      expect(onToast).not.toHaveBeenCalled()
    })
  })

  it('does not fire concurrent pulls', async () => {
    let resolveFirst: ((v: GitPullResult) => void) | null = null
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      return new Promise<GitPullResult>((r) => { resolveFirst = r })
    })

    const { result } = renderSync()

    // Wait for startup conflict check to complete and pull to start
    await waitFor(() => {
      const pullCalls = mockInvokeFn.mock.calls.filter((c: unknown[]) => c[0] === 'git_pull').length
      expect(pullCalls).toBe(1)
    })

    // Trigger a manual sync while first is still running
    act(() => {
      result.current.triggerSync()
    })

    // Should NOT have fired a second git_pull call
    const pullCalls = () => mockInvokeFn.mock.calls.filter((c: unknown[]) => c[0] === 'git_pull').length
    expect(pullCalls()).toBe(1)

    // Resolve the first
    await act(async () => {
      resolveFirst?.(upToDate())
    })
  })

  it('exposes lastCommitInfo after sync', async () => {
    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.lastCommitInfo).toEqual(MOCK_COMMIT_INFO)
      expect(mockInvokeFn).toHaveBeenCalledWith('get_last_commit_info', {
        documentRootPath: '/Users/example/Ink',
      })
    })
  })

  it('skips pull when paused via pausePull', async () => {
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    // Pause and clear mocks
    act(() => { result.current.pausePull() })
    mockInvokeFn.mockClear()

    // Trigger sync while paused
    act(() => { result.current.triggerSync() })

    // Should not have called git_pull
    const pullCalls = mockInvokeFn.mock.calls.filter((c: unknown[]) => c[0] === 'git_pull').length
    expect(pullCalls).toBe(0)

    // Resume
    act(() => { result.current.resumePull() })
  })

  it('handles error status from git_pull result', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(null)
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      return Promise.resolve({
        status: 'error', message: 'remote: Not Found', updatedFiles: [], conflictFiles: [],
      })
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('error')
    })
  })

  it('detects pre-existing conflicts on startup before pulling', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve(['note.md', 'plan.md'])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(upToDate())
    })
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('conflict')
      expect(result.current.conflictFiles).toEqual(['note.md', 'plan.md'])
      expect(onConflict).toHaveBeenCalledWith(['note.md', 'plan.md'])
    })

    // Should NOT have called git_pull since conflicts were found on startup
    const pullCalls = mockInvokeFn.mock.calls.filter((c: unknown[]) => c[0] === 'git_pull')
    expect(pullCalls).toHaveLength(0)
  })

  it('calls onSyncUpdated when pull has updates', async () => {
    const onSyncUpdated = vi.fn()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      return Promise.resolve(updated(['note.md']))
    })
    renderHook(() =>
      useAutoSync({
        documentRootPath: '/Users/example/Ink',
        intervalMinutes: 5,
        onDocumentRootUpdated,
        onSyncUpdated,
        onConflict,
        onToast,
      }),
    )

    await waitFor(() => {
      expect(onSyncUpdated).toHaveBeenCalledOnce()
    })
  })

  it('does not call onSyncUpdated when pull is up_to_date', async () => {
    const onSyncUpdated = vi.fn()
    renderHook(() =>
      useAutoSync({
        documentRootPath: '/Users/example/Ink',
        intervalMinutes: 5,
        onDocumentRootUpdated,
        onSyncUpdated,
        onConflict,
        onToast,
      }),
    )

    await waitFor(() => {
      expect(onDocumentRootUpdated).not.toHaveBeenCalled()
    })
    expect(onSyncUpdated).not.toHaveBeenCalled()
  })

  it('manual triggerSync refreshes visible repository state after an up-to-date pull', async () => {
    const onSyncUpdated = vi.fn()
    const { result } = renderHook(() =>
      useAutoSync({
        documentRootPath: '/Users/example/Ink',
        intervalMinutes: 5,
        onDocumentRootUpdated,
        onSyncUpdated,
        onConflict,
        onToast,
      }),
    )

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })
    expect(onDocumentRootUpdated).not.toHaveBeenCalled()
    expect(onSyncUpdated).not.toHaveBeenCalled()

    mockInvokeFn.mockClear()
    onDocumentRootUpdated.mockClear()

    await act(async () => {
      result.current.triggerSync('/Users/example/Ink')
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(onDocumentRootUpdated).toHaveBeenCalledWith([], '/Users/example/Ink')
      expect(onSyncUpdated).toHaveBeenCalledOnce()
    })
  })

  it('detects conflicts when git_pull returns error with unresolved conflicts', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve(['conflict.md'])
      if (cmd === 'get_last_commit_info') return Promise.resolve(null)
      return Promise.resolve({
        status: 'error', message: 'Pull failed', updatedFiles: [], conflictFiles: [],
      })
    })
    const { result } = renderSync()

    // Startup check finds conflicts, so pull is skipped
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('conflict')
      expect(result.current.conflictFiles).toEqual(['conflict.md'])
    })
  })

  it('pulls, pushes, and emits a success toast when recovery succeeds', async () => {
    const onSyncUpdated = vi.fn()
    let pullCount = 0

    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve(null)
      if (cmd === 'git_pull') {
        pullCount += 1
        return Promise.resolve(pullCount === 1 ? upToDate() : updated(['note.md']))
      }
      if (cmd === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed successfully' })
      return Promise.resolve(upToDate())
    })

    const { result } = renderHook(() =>
      useAutoSync({
        documentRootPath: '/Users/example/Ink',
        intervalMinutes: 5,
        onDocumentRootUpdated,
        onSyncUpdated,
        onConflict,
        onToast,
      }),
    )

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    await act(async () => {
      result.current.pullAndPush()
    })

    await waitFor(() => {
      expect(onDocumentRootUpdated).toHaveBeenCalledWith(['note.md'], '/Users/example/Ink')
      expect(onSyncUpdated).toHaveBeenCalled()
      expect(onToast).toHaveBeenCalledWith('Pulled and pushed successfully')
      expect(result.current.syncStatus).toBe('idle')
    })
  })

})
