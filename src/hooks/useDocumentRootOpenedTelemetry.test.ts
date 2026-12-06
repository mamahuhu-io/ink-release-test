import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useDocumentRootOpenedTelemetry } from './useDocumentRootOpenedTelemetry'
import type { GitRepoState } from './useGitSetupState'

const mocks = vi.hoisted(() => ({ track: vi.fn(), invoke: vi.fn(), mockInvoke: vi.fn(), native: vi.fn() }))
vi.mock('../lib/telemetry', () => ({ trackEvent: mocks.track }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: mocks.invoke }))
vi.mock('../mock-tauri/index', () => ({ isTauri: mocks.native, mockInvoke: mocks.mockInvoke }))

function renderTelemetry(gitRepoState: GitRepoState = 'missing', entryCount = 3) {
  return renderHook((props) => useDocumentRootOpenedTelemetry(props), {
    initialProps: { gitRepoState, entryCount, resolvedPath: '/documents' },
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.native.mockReturnValue(false)
  mocks.mockInvoke.mockResolvedValue({ rootRelation: 'ancestor', resolutionFailure: null })
  mocks.invoke.mockResolvedValue({ rootRelation: 'same', resolutionFailure: null })
})

describe('document root opened telemetry', () => {
  it('emits the document event with counts and no paths for a non-Git folder', async () => {
    renderTelemetry()
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('document_root_opened', {
      git_root_relation: 'none', has_git: 0, file_count: 3,
    }))
    expect(mocks.mockInvoke).not.toHaveBeenCalled()
    expect(mocks.invoke).not.toHaveBeenCalled()
  })

  it('waits for index entries and a known Git state before recording', async () => {
    const { rerender } = renderTelemetry('checking', 0)
    await act(async () => { await Promise.resolve() })
    expect(mocks.track).not.toHaveBeenCalled()
    rerender({ gitRepoState: 'checking', entryCount: 3, resolvedPath: '/documents' })
    expect(mocks.track).not.toHaveBeenCalled()
    rerender({ gitRepoState: 'ready', entryCount: 3, resolvedPath: '/documents' })
    await waitFor(() => expect(mocks.track).toHaveBeenCalledTimes(1))
  })

  it('records each root transition once without repeating on index refresh', async () => {
    const { rerender } = renderTelemetry()
    await waitFor(() => expect(mocks.track).toHaveBeenCalledTimes(1))
    rerender({ gitRepoState: 'missing', entryCount: 4, resolvedPath: '/documents' })
    await act(async () => { await Promise.resolve() })
    expect(mocks.track).toHaveBeenCalledTimes(1)
    rerender({ gitRepoState: 'missing', entryCount: 4, resolvedPath: '/other' })
    await waitFor(() => expect(mocks.track).toHaveBeenCalledTimes(2))
  })

  it.each([false, true])('resolves Git context through the native=%s bridge', async (native) => {
    mocks.native.mockReturnValue(native)
    renderTelemetry('ready')
    const selected = native ? mocks.invoke : mocks.mockInvoke
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('document_root_opened', {
      git_root_relation: native ? 'same' : 'ancestor', has_git: 1, file_count: 3,
    }))
    expect(selected).toHaveBeenCalledExactlyOnceWith('get_git_document_context', { documentRootPath: '/documents' })
  })

  it('retains the safe failure event when Git context lookup rejects', async () => {
    mocks.mockInvoke.mockRejectedValue(new Error('/private/path must not be recorded'))
    renderTelemetry('ready')
    await waitFor(() => expect(mocks.track).toHaveBeenCalledTimes(2))
    expect(mocks.track).toHaveBeenNthCalledWith(1, 'document_root_opened', {
      git_root_relation: 'none', has_git: 1, file_count: 3,
    })
    expect(mocks.track).toHaveBeenNthCalledWith(2, 'git_root_resolution_failed', { reason: 'command_failed' })
  })
})
