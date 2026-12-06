import type { PropsWithChildren } from 'react'
import { render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AiWorkspaceWindowApp } from './AiWorkspaceWindowApp'
import { AppAiWorkspaceSurface } from './AppAiWorkspaceSurface'

const state = vi.hoisted(() => {
  const context: { documentRootPath: string; documentRootPaths?: string[] } = { documentRootPath: '/context' }
  const shared: { documentRootPaths?: string[] } = {}
  return { context, shared }
})

vi.mock('../mock-tauri/index', () => ({ isTauri: () => false }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => vi.fn()) }))
vi.mock('../hooks/useSettings', () => ({
  useSettings: () => ({ settings: { ai_features_enabled: true }, loaded: true, saveSettings: vi.fn() }),
}))
vi.mock('../hooks/useAiAgentsStatus', () => ({ useAiAgentsStatus: () => ({}) }))
vi.mock('../hooks/useAiGuidanceStatus', () => ({ useAiGuidanceStatus: () => ({ status: undefined }) }))
vi.mock('../hooks/useAppPreferences', () => ({
  AppPreferencesProvider: ({ children }: PropsWithChildren) => children,
  useAppPreferences: () => ({ appLocale: 'en', aiAgentPreferences: { defaultAiAgent: 'codex' } }),
}))
vi.mock('../lib/aiWorkspaceWindowSharedContext', () => ({
  aiWorkspaceWindowSharedContextSnapshot: () => state.shared,
  subscribeAiWorkspaceWindowSharedContext: () => vi.fn(),
}))
vi.mock('../utils/openAiWorkspaceWindow', () => ({
  AI_WORKSPACE_CONTEXT_UPDATED_EVENT: 'context-updated',
  readAiWorkspaceWindowContext: () => state.context,
  closeCurrentAiWorkspaceWindow: vi.fn(), dockCurrentAiWorkspaceWindow: vi.fn(),
}))
vi.mock('./AppAiWorkspaceSurface', () => ({ AppAiWorkspaceSurface: vi.fn(() => null) }))
vi.mock('./Toast', () => ({ Toast: () => null }))

beforeEach(() => {
  vi.clearAllMocks()
  state.context.documentRootPaths = undefined
  state.shared.documentRootPaths = undefined
})

function renderedDirectoryGrants() {
  const call = vi.mocked(AppAiWorkspaceSurface).mock.calls.at(-1)
  if (!call) throw new Error('AI workspace did not render')
  return call[0].documentRootPaths
}

it('does not turn pop-out context into directory grants', () => {
  render(<AiWorkspaceWindowApp />)
  expect(renderedDirectoryGrants()).toEqual([])
})

it('preserves an explicit empty list instead of using another window scope', () => {
  state.context.documentRootPaths = []
  state.shared.documentRootPaths = ['/shared']
  render(<AiWorkspaceWindowApp />)
  expect(renderedDirectoryGrants()).toEqual([])
})

it('uses only the explicit shared directory list when no local list is supplied', () => {
  state.shared.documentRootPaths = ['/chosen']
  render(<AiWorkspaceWindowApp />)
  expect(renderedDirectoryGrants()).toEqual(['/chosen'])
})
