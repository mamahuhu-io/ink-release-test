import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AiWorkspace } from './AiWorkspace'
import { GuidanceWarning } from './AiWorkspaceChrome'
import { loadLocale } from '../lib/i18n'

import {
  createAiAgentAvailability,
  createMissingAiAgentsStatus,
  type AiAgentReadiness,
  type AiAgentsStatus,
} from '../lib/aiAgents'
import type { AiModelProvider } from '../lib/aiTargets'
import type { AgentStatus } from '../hooks/useCliAiAgent'
import { resetDocumentRootPreferencesStore } from '../utils/documentRootPreferencesStore'
import type { FileEntry } from '../types'
import type { AiGuidanceStatus } from '../lib/aiGuidance'
import { setPreferredAgentModel } from '../lib/aiAgentModels'
import { mockInvoke } from '../mock-tauri/index'

let mockedAgentStatus: AgentStatus = 'idle'
let mockMessages: ReturnType<typeof import('../hooks/useCliAiAgent').useCliAiAgent>['messages'] = []
let controllerCalls: unknown[] = []
const addLocalMarkerMock = vi.fn()
const { generateTitleMock } = vi.hoisted(() => ({
  generateTitleMock: vi.fn(),
}))

const localStorageMock = (() => {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
  }
})()

Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true, writable: true })

vi.mock('./useAiPanelController', () => ({
  useAiPanelController: (args: unknown) => {
    controllerCalls.push(args)
    return {
      agent: {
        messages: mockMessages,
        status: mockedAgentStatus,
        sendMessage: vi.fn(),
        clearConversation: vi.fn(),
        addLocalMarker: addLocalMarkerMock,
      },
      input: '',
      setInput: vi.fn(),
      linkedEntries: [],
      hasContext: false,
      isActive: false,
      permissionMode: 'safe',
      handleSend: vi.fn(),
      handleNavigateWikilink: vi.fn(),
      handlePermissionModeChange: vi.fn(),
      handleNewChat: vi.fn(),
    }
  },
}))

vi.mock('./AiPanel', () => ({
  AiPanelView: ({
    composerControls,
    defaultAiAgentReadiness,
    defaultAiAgentReady,
    onMessageHistoryScrollStateChange,
    onSendPrompt,
    showHeader,
  }: {
    composerControls?: ReactNode
    defaultAiAgentReadiness?: AiAgentReadiness
    defaultAiAgentReady?: boolean
    onMessageHistoryScrollStateChange?: (scrolled: boolean) => void
    onSendPrompt?: (prompt: string) => void
    showHeader?: boolean
  }) => (
    <div
      data-testid="ai-panel-view"
      data-agent-readiness={defaultAiAgentReadiness}
      data-agent-ready={String(defaultAiAgentReady)}
      data-show-header={String(showHeader)}
    >
      <button type="button" onClick={() => onSendPrompt?.('summarize quarterly sponsor outreach')}>
        Send mocked prompt
      </button>
      <button type="button" onClick={() => onMessageHistoryScrollStateChange?.(true)}>
        Mock history scroll
      </button>
      {composerControls}
    </div>
  ),
}))

vi.mock('../utils/aiConversationTitle', () => ({
  generateAiConversationTitleForTarget: generateTitleMock,
}))

function installedStatuses(): AiAgentsStatus {
  return {
    ...createMissingAiAgentsStatus(),
    claude_code: createAiAgentAvailability('installed', '1.0.0'),
    codex: createAiAgentAvailability('installed', '0.9.0'),
    antigravity: createAiAgentAvailability('missing', null),
  }
}

const providers: AiModelProvider[] = [
  {
    id: 'ollama-local',
    name: 'Ollama',
    kind: 'ollama',
    api_key_storage: 'none',
    models: [{
      id: 'llama3.2',
      display_name: 'Llama 3.2',
      capabilities: { streaming: true, tools: false, vision: false, json_mode: false, reasoning: false },
    }],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'open_ai',
    api_key_storage: 'env',
    api_key_env_var: 'OPENAI_API_KEY',
    models: [{
      id: 'gpt-4.1',
      display_name: 'GPT-4.1',
      capabilities: { streaming: true, tools: true, vision: true, json_mode: true, reasoning: true },
    }],
  },
]

function makeEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    aliases: [],
    archived: false,
    belongsTo: [],
    color: null,
    createdAt: 1700000000,
    favorite: false,
    favoriteIndex: null,
    fileSize: 100,
    filename: 'active.md',
    hasH1: false,
    icon: null,
    isA: 'Note',
    listPropertiesDisplay: [],
    modifiedAt: 1700000000,
    order: null,
    organized: false,
    outgoingLinks: [],
    path: '/tmp/vault/active.md',
    properties: {},
    relatedTo: [],
    relationships: {},
    sidebarLabel: null,
    snippet: '',
    sort: null,
    status: null,
    template: null,
    title: 'Active',
    view: null,
    visible: null,
    wordCount: 0,
    ...overrides,
  }
}

function contextReadyControllerCalls(): unknown[] {
  return controllerCalls.filter((args) => {
    const call = args as { activeEntry?: unknown; entries?: unknown[] }
    return call.activeEntry !== null && call.activeEntry !== undefined && Array.isArray(call.entries)
  })
}

describe('AiWorkspace', () => {
  beforeAll(async () => {
    await mockInvoke('get_ai_agent_model_catalog')
  })

  beforeEach(() => {
    mockedAgentStatus = 'idle'
    mockMessages = []
    controllerCalls = []
    addLocalMarkerMock.mockReset()
    generateTitleMock.mockReset()
    generateTitleMock.mockResolvedValue('Quarterly sponsor outreach')
    localStorage.clear()
    resetDocumentRootPreferencesStore()
  })

  it('separates the guidance warning from the header and uses a short restore action', () => {
    const status: AiGuidanceStatus = {
      agentsState: 'missing',
      claudeState: 'managed',
      geminiState: 'managed',
      canRestore: true,
    }

    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={providers}
        aiGuidanceStatus={status}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
        onRestoreAiGuidance={vi.fn()}
      />,
    )

    expect(screen.getByText('Folder guidance needs attention: Ink guidance missing or broken')).toHaveClass('min-w-0')
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
    expect(screen.getByText('Folder guidance needs attention: Ink guidance missing or broken').parentElement).toHaveClass('border-y')
  })

  it('does not archive an empty chat', () => {
    render(<AiWorkspace open mode="docked" aiAgentsStatus={installedStatuses()} aiModelProviders={providers} documentRootPath="/tmp/vault" onClose={vi.fn()} />)

    const archiveButtons = screen.getAllByRole('button', { name: 'Archive chat' })
    expect(archiveButtons.every((button) => button.hasAttribute('disabled'))).toBe(true)
    fireEvent.click(archiveButtons[0])

    expect(screen.getAllByText('AI Chat').length).toBeGreaterThan(0)
    expect(screen.queryByText('AI Chat 2')).toBeNull()
  })

  it('activates a visible chat when persisted settings start with an archived chat', () => {
    render(
      <AiWorkspace
        open
        mode="docked"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={providers}
        conversationSettings={[
          { id: 'archived-chat', title: 'Old Chat', target_id: null, archived: true },
          { id: 'visible-chat', title: 'Live Chat', target_id: null, archived: false },
        ]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByTestId('ai-workspace-session-visible-chat')).toHaveClass('flex')
    expect(screen.getByTestId('ai-workspace-session-archived-chat')).toHaveClass('hidden')
  })

  it('passes document root context only to the active conversation controller', () => {
    const entries = [
      makeEntry({ path: '/tmp/vault/active.md', filename: 'active.md', title: 'Active' }),
      makeEntry({ path: '/tmp/vault/related.md', filename: 'related.md', title: 'Related' }),
    ]
    const singleConversation = render(
      <AiWorkspace
        open
        mode="docked"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={providers}
        activeEntry={entries[0]}
        entries={entries}
        conversationSettings={[
          { id: 'active-chat', title: 'Live Chat', target_id: null, archived: false },
        ]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )
    const activeContextCallCount = contextReadyControllerCalls().length
    singleConversation.unmount()
    controllerCalls = []

    render(
      <AiWorkspace
        open
        mode="docked"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={providers}
        activeEntry={entries[0]}
        entries={entries}
        conversationSettings={[
          { id: 'active-chat', title: 'Live Chat', target_id: null, archived: false },
          { id: 'inactive-chat', title: 'Later Chat', target_id: null, archived: false },
        ]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByTestId('ai-workspace-session-active-chat')).toHaveClass('flex')
    expect(screen.getByTestId('ai-workspace-session-inactive-chat')).toHaveClass('hidden')
    expect(contextReadyControllerCalls()).toHaveLength(activeContextCallCount)
  })

  it('shows grouped target choices without missing agents', async () => {
    render(<AiWorkspace open mode="docked" aiAgentsStatus={installedStatuses()} aiModelProviders={providers} documentRootPath="/tmp/vault" onClose={vi.fn()} />)

    const trigger = screen.getByTestId('ai-workspace-target-trigger')
    act(() => {
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    })
    const menu = await screen.findByRole('menu')

    expect(within(menu).getByText('Local models')).toBeTruthy()
    expect(within(menu).getByText('API models')).toBeTruthy()
    expect(within(menu).getByText('Claude Code')).toBeTruthy()
    expect(within(menu).getByText('Codex')).toBeTruthy()
    expect(within(menu).queryByText('Antigravity CLI')).toBeNull()
    expect(within(menu).getByText('Ollama · Llama 3.2')).toBeTruthy()
    expect(within(menu).getByText('OpenAI · GPT-4.1')).toBeTruthy()
  })

  it('persists a verified model with the conversation and next invocation', async () => {
    const onConversationSettingsChange = vi.fn()
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={[]}
        conversationSettings={[{
          id: 'codex-chat',
          title: 'Codex chat',
          target_id: 'agent:codex',
          model_id: null,
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
        onConversationSettingsChange={onConversationSettingsChange}
      />,
    )

    const trigger = await screen.findByTestId('ai-workspace-target-trigger')
    expect(trigger).toHaveAccessibleName('AI target: Codex, Model: Agent default')
    await waitFor(() => expect(trigger).toHaveAttribute('aria-busy', 'false'))
    act(() => {
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    })
    fireEvent.click(within(await screen.findByRole('menu')).getByText('GPT-5.6 Sol'))

    await waitFor(() => {
      expect(onConversationSettingsChange).toHaveBeenLastCalledWith([
        expect.objectContaining({ id: 'codex-chat', model_id: 'gpt-5.6-sol' }),
      ])
    })
    expect(controllerCalls.at(-1)).toEqual(expect.objectContaining({ model: 'gpt-5.6-sol' }))
  })

  it('combines installed agents and their models in one composer selector', async () => {
    const onConversationSettingsChange = vi.fn()
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={[]}
        conversationSettings={[{
          id: 'combined-picker-chat',
          title: 'Combined picker chat',
          target_id: 'agent:codex',
          model_id: null,
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
        onConversationSettingsChange={onConversationSettingsChange}
      />,
    )

    const trigger = await screen.findByTestId('ai-workspace-target-trigger')
    expect(screen.queryByTestId('ai-workspace-model-trigger')).toBeNull()
    expect(trigger).toHaveAccessibleName('AI target: Codex, Model: Agent default')
    expect(screen.getByTestId('ai-workspace-composer-controls')).toHaveClass('flex', 'items-center')
    await waitFor(() => expect(trigger).toHaveAttribute('aria-busy', 'false'))

    act(() => {
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    })
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Claude Code')).toBeTruthy()
    expect(within(menu).getByText('Codex')).toBeTruthy()
    fireEvent.click(within(menu).getByText('GPT-5.6 Sol'))

    await waitFor(() => {
      expect(onConversationSettingsChange).toHaveBeenLastCalledWith([
        expect.objectContaining({
          id: 'combined-picker-chat',
          target_id: 'agent:codex',
          model_id: 'gpt-5.6-sol',
        }),
      ])
    })
    expect(trigger).toHaveAccessibleName('AI target: Codex, Model: GPT-5.6 Sol')
  })

  it('restores independent model preferences when switching agents', async () => {
    setPreferredAgentModel('codex', 'gpt-5.6-terra')
    setPreferredAgentModel('claude_code', 'sonnet')
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={[]}
        conversationSettings={[{
          id: 'switch-chat',
          title: 'Switch chat',
          target_id: 'agent:codex',
          model_id: 'gpt-5.6-terra',
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )

    const targetTrigger = await screen.findByTestId('ai-workspace-target-trigger')
    await waitFor(() => {
      expect(targetTrigger).toHaveAccessibleName('AI target: Codex, Model: GPT-5.6 Terra')
      expect(targetTrigger).toHaveAttribute('aria-busy', 'false')
    })
    act(() => {
      targetTrigger.focus()
      fireEvent.keyDown(targetTrigger, { key: 'ArrowDown' })
    })
    fireEvent.click(within(await screen.findByRole('menu')).getByText('Sonnet'))
    await waitFor(() => {
      expect(screen.getByTestId('ai-workspace-target-trigger')).toHaveAccessibleName('AI target: Claude Code, Model: Sonnet')
    })

    const claudeTrigger = screen.getByTestId('ai-workspace-target-trigger')
    act(() => {
      claudeTrigger.focus()
      fireEvent.keyDown(claudeTrigger, { key: 'ArrowDown' })
    })
    fireEvent.click(within(await screen.findByRole('menu')).getByText('GPT-5.6 Terra'))
    await waitFor(() => {
      expect(screen.getByTestId('ai-workspace-target-trigger')).toHaveAccessibleName('AI target: Codex, Model: GPT-5.6 Terra')
    })
  })

  it('falls back visibly when a saved model is no longer available', async () => {
    setPreferredAgentModel('codex', 'removed-model')
    const onConversationSettingsChange = vi.fn()
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={[]}
        conversationSettings={[{
          id: 'legacy-model-chat',
          title: 'Legacy model chat',
          target_id: 'agent:codex',
          model_id: 'removed-model',
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
        onConversationSettingsChange={onConversationSettingsChange}
      />,
    )

    await waitFor(() => {
      expect(addLocalMarkerMock).toHaveBeenCalledWith(expect.stringContaining('Agent default'))
    })
    expect(onConversationSettingsChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'legacy-model-chat', model_id: null }),
    ])
    expect(controllerCalls.at(-1)).toEqual(expect.objectContaining({ model: undefined }))
  })

  it('locks the combined agent and model selector while a response is active', async () => {
    mockedAgentStatus = 'thinking'
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={[]}
        conversationSettings={[{
          id: 'running-chat',
          title: 'Running chat',
          target_id: 'agent:codex',
          model_id: 'gpt-5.6-sol',
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByTestId('ai-workspace-target-trigger')).toBeDisabled()
    expect(screen.queryByTestId('ai-workspace-model-trigger')).toBeNull()
  })

  it('keeps direct API model targets separate from agent model choices', async () => {
    render(
      <AiWorkspace
        open
        mode="side"
        aiAgentsStatus={installedStatuses()}
        aiModelProviders={providers}
        conversationSettings={[{
          id: 'api-chat',
          title: 'API chat',
          target_id: 'model:openai/gpt-4.1',
          model_id: null,
          archived: false,
        }]}
        documentRootPath="/tmp/vault"
        onClose={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('ai-workspace-model-trigger')).toBeNull()
      expect(controllerCalls.at(-1)).toEqual(expect.objectContaining({ model: undefined }))
    })
  })
})


it('localizes the guidance warning and its summary together', async () => {
  await loadLocale('zh-CN')
  render(<GuidanceWarning locale="zh-CN" status={{ agentsState: 'missing', claudeState: 'managed', geminiState: 'managed', canRestore: true }} />)
  expect(screen.getByText('文件夹指引需要处理：Ink指引缺失或损坏')).toBeInTheDocument()
})
