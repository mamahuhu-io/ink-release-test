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

  it('marks pull_required when the recovery push is still rejected', async () => {
    let pullCount = 0

    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve(null)
      if (cmd === 'git_pull') {
        pullCount += 1
        return Promise.resolve(pullCount === 1 ? upToDate() : upToDate())
      }
      if (cmd === 'git_push') {
        return Promise.resolve({
          status: 'rejected',
          message: 'Push rejected: remote has new commits. Pull first, then push.',
        })
      }
      return Promise.resolve(upToDate())
    })

    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    await act(async () => {
      result.current.pullAndPush()
    })

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('pull_required')
      expect(onToast).toHaveBeenCalledWith('Push still rejected after pull — try again')
    })
  })

  it('manual triggerSync targets an explicit repository path', async () => {
    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    mockInvokeFn.mockClear()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve({ branch: 'main', ahead: 0, behind: 0, hasRemote: true })
      return Promise.resolve(updated(['work.md']))
    })

    await act(async () => {
      result.current.triggerSync('/Users/luca/Work')
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/luca/Work' })
      expect(onDocumentRootUpdated).toHaveBeenCalledWith(['work.md'], '/Users/luca/Work')
    })
  })

  it('manual triggerSync syncs every active repository by default', async () => {
    const { result } = renderSync(5, true, ['/Users/example/Ink', '/Users/luca/Work'])
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    mockInvokeFn.mockClear()
    mockInvokeFn.mockImplementation((cmd: string, args: { documentRootPath?: string } = {}) => {
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve({ branch: 'main', ahead: 0, behind: 0, hasRemote: true })
      if (cmd === 'git_pull') return Promise.resolve(updated([args.documentRootPath?.endsWith('/Work') ? 'work.md' : 'home.md']))
      return Promise.resolve(upToDate())
    })

    await act(async () => {
      result.current.triggerSync()
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/luca/Work' })
      expect(onDocumentRootUpdated).toHaveBeenCalledWith(['home.md'], '/Users/example/Ink')
      expect(onDocumentRootUpdated).toHaveBeenCalledWith(['work.md'], '/Users/luca/Work')
      expect(onToast).toHaveBeenCalledWith('Pulled 2 update(s) from remote')
    })
  })

  it('pullAndPush pulls and pushes every active repository by default', async () => {
    const { result } = renderSync(5, true, ['/Users/example/Ink', '/Users/luca/Work'])
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    mockInvokeFn.mockClear()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve({ branch: 'main', ahead: 0, behind: 0, hasRemote: true })
      if (cmd === 'git_pull') return Promise.resolve(upToDate())
      if (cmd === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed successfully' })
      return Promise.resolve(upToDate())
    })

    await act(async () => {
      result.current.pullAndPush()
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/luca/Work' })
      expect(mockInvokeFn).toHaveBeenCalledWith('git_push', { documentRootPath: '/Users/example/Ink' })
      expect(mockInvokeFn).toHaveBeenCalledWith('git_push', { documentRootPath: '/Users/luca/Work' })
      expect(onToast).toHaveBeenCalledWith('Pulled and pushed successfully')
    })
  })

  it('pullAndPush skips push for local-only repositories with no remote', async () => {
    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    mockInvokeFn.mockClear()
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve({ branch: 'main', ahead: 0, behind: 0, hasRemote: false })
      if (cmd === 'git_pull') {
        return Promise.resolve({
          status: 'no_remote',
          message: 'No remote configured',
          updatedFiles: [],
          conflictFiles: [],
        })
      }
      if (cmd === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed successfully' })
      return Promise.resolve(upToDate())
    })

    await act(async () => {
      result.current.pullAndPush()
    })

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_pull', { documentRootPath: '/Users/example/Ink' })
      expect(mockInvokeFn).not.toHaveBeenCalledWith('git_push', { documentRootPath: '/Users/example/Ink' })
      expect(result.current.syncStatus).toBe('idle')
    })
  })

  it('surfaces pull conflicts and pull errors during recovery pushes', async () => {
    let mode: 'conflict' | 'error' = 'conflict'

    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'get_conflict_files') return Promise.resolve([])
      if (cmd === 'get_last_commit_info') return Promise.resolve(MOCK_COMMIT_INFO)
      if (cmd === 'git_remote_status') return Promise.resolve(null)
      if (cmd === 'git_pull') {
        return Promise.resolve(
          mode === 'conflict'
            ? conflict(['note.md'])
            : { status: 'error', message: 'fetch failed', updatedFiles: [], conflictFiles: [] },
        )
      }
      if (cmd === 'git_push') return Promise.resolve({ status: 'ok', message: 'Pushed successfully' })
      return Promise.resolve(upToDate())
    })

    const { result } = renderSync()
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    await act(async () => {
      result.current.pullAndPush()
    })
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('conflict')
      expect(result.current.conflictFiles).toEqual(['note.md'])
    })

    mode = 'error'
    await act(async () => {
      result.current.pullAndPush()
    })
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('error')
      expect(onToast).toHaveBeenCalledWith('Pull failed: fetch failed')
    })
  })

  it('exposes a direct push-rejected handler for external workflows', async () => {
    const { result } = renderSync()

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('idle')
    })

    act(() => {
      result.current.handlePushRejected()
    })

    expect(result.current.syncStatus).toBe('pull_required')
  })
})
