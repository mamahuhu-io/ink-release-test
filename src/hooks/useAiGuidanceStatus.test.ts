import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAiGuidanceStatus } from './useAiGuidanceStatus'

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: vi.fn(() => false),
  mockInvoke: vi.fn(),
}))

const { invoke } = await import('@tauri-apps/api/core')
const { isTauri } = await import('../mock-tauri/index')
const { mockInvoke } = await import('../mock-tauri/index') as { mockInvoke: ReturnType<typeof vi.fn> }

describe('useAiGuidanceStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isTauri).mockReturnValue(false)
  })

  it('starts in checking state and resolves guidance status', async () => {
    mockInvoke.mockResolvedValue({
      agents_state: 'managed',
      claude_state: 'broken',
      gemini_state: 'missing',
      can_restore: true,
    })

    const { result } = renderHook(() => useAiGuidanceStatus('/vault'))

    expect(mockInvoke).toHaveBeenCalledWith('get_ai_guidance_status', { documentRootPath: '/vault' })
    expect(result.current.status.agentsState).toBe('checking')
    expect(result.current.status.claudeState).toBe('checking')
    expect(result.current.status.geminiState).toBe('checking')

    await waitFor(() => {
      expect(result.current.status).toEqual({
        agentsState: 'managed',
        claudeState: 'broken',
        geminiState: 'missing',
        canRestore: true,
      })
    })
  })

  it('uses the document root argument for native status requests', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    vi.mocked(invoke).mockResolvedValue({ agents_state: 'custom', can_restore: false })
    const { result } = renderHook(() => useAiGuidanceStatus('/documents'))
    await waitFor(() => expect(result.current.status.agentsState).toBe('custom'))
    expect(invoke).toHaveBeenCalledWith('get_ai_guidance_status', { documentRootPath: '/documents' })
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('refreshes on demand', async () => {
    mockInvoke
      .mockResolvedValueOnce({
        agents_state: 'managed',
        claude_state: 'managed',
        gemini_state: 'managed',
        can_restore: false,
      })
      .mockResolvedValueOnce({
        agents_state: 'managed',
        claude_state: 'broken',
        gemini_state: 'managed',
        can_restore: true,
      })

    const { result } = renderHook(() => useAiGuidanceStatus('/vault'))

    await waitFor(() => {
      expect(result.current.status.canRestore).toBe(false)
    })

    await act(async () => {
      await result.current.refresh()
    })

    expect(mockInvoke).toHaveBeenLastCalledWith('get_ai_guidance_status', { documentRootPath: '/vault' })
    expect(result.current.status).toEqual({
      agentsState: 'managed',
      claudeState: 'broken',
      geminiState: 'managed',
      canRestore: true,
    })
  })
})
