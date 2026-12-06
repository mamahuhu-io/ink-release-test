import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useConflictResolver } from './useConflictResolver'
import type { AppLocale } from '../lib/i18n'

const mockInvokeFn = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mockInvokeFn(...args),
}))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (...args: unknown[]) => mockInvokeFn(...args),
}))

describe('useConflictResolver', () => {
  const onResolved = vi.fn()
  const onToast = vi.fn()
  const onOpenFile = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockInvokeFn.mockResolvedValue(undefined)
  })

  function renderResolver(files: string[] = ['note.md', 'plan.md'], locale: AppLocale = 'en') {
    const hook = renderHook(({ locale: selectedLocale }) =>
      useConflictResolver({
        documentRootPath: '/vault',
        locale: selectedLocale,
        onResolved,
        onToast,
        onOpenFile,
      }),
      { initialProps: { locale } },
    )
    // Initialize files
    act(() => { hook.result.current.initFiles(files) })
    return hook
  }

  it('initializes file states from conflict files', () => {
    const { result } = renderResolver()
    expect(result.current.fileStates).toHaveLength(2)
    expect(result.current.fileStates[0]).toEqual({ file: 'note.md', resolution: null, resolving: false })
    expect(result.current.fileStates[1]).toEqual({ file: 'plan.md', resolution: null, resolving: false })
    expect(result.current.allResolved).toBe(false)
  })

  it.each([
    { file: 'note.md', index: 0, strategy: 'ours' as const },
    { file: 'plan.md', index: 1, strategy: 'theirs' as const },
  ])('resolves a file with $strategy strategy', async ({ file, index, strategy }) => {
    const { result } = renderResolver()

    await act(async () => {
      await result.current.resolveFile(file, strategy)
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('git_resolve_conflict', {
      documentRootPath: '/vault', file, strategy,
    })
    expect(result.current.fileStates.at(index)?.resolution).toBe(strategy)
  })

  it('marks allResolved when all files are resolved', async () => {
    const { result } = renderResolver()

    await act(async () => {
      await result.current.resolveFile('note.md', 'ours')
    })
    expect(result.current.allResolved).toBe(false)

    await act(async () => {
      await result.current.resolveFile('plan.md', 'theirs')
    })
    expect(result.current.allResolved).toBe(true)
  })

  it('sets manual resolution when opening in editor', () => {
    const { result } = renderResolver()

    act(() => { result.current.openInEditor('note.md') })

    expect(onOpenFile).toHaveBeenCalledWith('note.md')
    expect(result.current.fileStates[0].resolution).toBe('manual')
  })

  it('commits resolution and calls onResolved', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'git_commit_conflict_resolution') return Promise.resolve('Committed')
      return Promise.resolve(undefined)
    })

    const { result } = renderResolver(['note.md'])

    await act(async () => {
      await result.current.resolveFile('note.md', 'ours')
    })

    await act(async () => {
      await result.current.commitResolution()
    })

    expect(mockInvokeFn).toHaveBeenCalledWith('git_commit_conflict_resolution', { documentRootPath: '/vault' })
    expect(onResolved).toHaveBeenCalled()
    expect(onToast).toHaveBeenCalledWith('Conflicts resolved — sync resumed')
  })

  it('does not commit when not all files are resolved', async () => {
    const { result } = renderResolver()

    await act(async () => {
      await result.current.commitResolution()
    })

    expect(mockInvokeFn).not.toHaveBeenCalledWith('git_commit_conflict_resolution', expect.anything())
  })

  it('shows error when resolve fails', async () => {
    mockInvokeFn.mockRejectedValueOnce(new Error('git checkout failed'))

    const { result } = renderResolver()

    await act(async () => {
      await result.current.resolveFile('note.md', 'ours')
    })

    expect(result.current.error).toContain('Failed to resolve note.md')
    expect(result.current.fileStates[0].resolution).toBeNull()
  })

  it('shows error when commit fails', async () => {
    mockInvokeFn.mockImplementation((cmd: string) => {
      if (cmd === 'git_commit_conflict_resolution') return Promise.reject(new Error('user.email not set'))
      return Promise.resolve(undefined)
    })

    const { result } = renderResolver(['note.md'])

    await act(async () => {
      await result.current.resolveFile('note.md', 'ours')
    })
    await act(async () => {
      await result.current.commitResolution()
    })

    expect(result.current.error).toContain('Commit failed')
    expect(onResolved).not.toHaveBeenCalled()
  })

  it('keeps resolution state when locale changes and localizes the commit result', async () => {
    const { result, rerender } = renderResolver(['note.md'])
    await act(async () => result.current.resolveFile('note.md', 'ours'))
    rerender({ locale: 'zh-CN' })
    expect(result.current.allResolved).toBe(true)
    await act(async () => result.current.commitResolution())
    expect(onToast).toHaveBeenLastCalledWith('冲突已解决，同步已恢复')
    expect(onResolved).toHaveBeenCalledOnce()
  })

  it('localizes file resolution and commit failures while retaining the raw error', async () => {
    const { result } = renderResolver(['note.md'], 'zh-CN')
    mockInvokeFn.mockRejectedValueOnce(new Error('denied'))
    await act(async () => result.current.resolveFile('note.md', 'ours'))
    expect(result.current.error).toBe('解决 note.md 的冲突失败：Error: denied')
    expect(result.current.fileStates[0].resolution).toBeNull()
    mockInvokeFn.mockResolvedValueOnce(undefined)
    await act(async () => result.current.resolveFile('note.md', 'ours'))
    mockInvokeFn.mockRejectedValueOnce(new Error('author missing'))
    await act(async () => result.current.commitResolution())
    expect(result.current.error).toBe('提交失败：Error: author missing')
    expect(onResolved).not.toHaveBeenCalled()
  })

  it('resets state on initFiles', async () => {
    const { result } = renderResolver(['note.md'])

    await act(async () => {
      await result.current.resolveFile('note.md', 'ours')
    })
    expect(result.current.fileStates[0].resolution).toBe('ours')

    act(() => { result.current.initFiles(['other.md']) })

    expect(result.current.fileStates).toHaveLength(1)
    expect(result.current.fileStates[0]).toEqual({ file: 'other.md', resolution: null, resolving: false })
    expect(result.current.error).toBeNull()
  })
})
