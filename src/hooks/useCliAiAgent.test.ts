import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCliAiAgent } from './useCliAiAgent'
import { streamAiAgent } from '../utils/streamAiAgent'
import { buildAgentSystemPrompt } from '../utils/ai-agent'
import { getAgentDocsPath } from '../lib/agentDocsPath'
import {
  cloneAiWorkspaceSessionUntilMessage,
  resetAiWorkspaceSessionStoreForTests,
} from '../lib/aiWorkspaceSessionStore'

vi.mock('../utils/streamAiAgent', () => ({
  streamAiAgent: vi.fn(),
}))

vi.mock('../utils/ai-agent', () => ({
  buildAgentSystemPrompt: vi.fn(() => 'default-system-prompt'),
}))

vi.mock('../lib/agentDocsPath', () => ({
  getAgentDocsPath: vi.fn(),
}))

const mockStreamAiAgent = vi.mocked(streamAiAgent)
const mockBuildAgentSystemPrompt = vi.mocked(buildAgentSystemPrompt)
const mockGetAgentDocsPath = vi.mocked(getAgentDocsPath)
const DOCUMENT_ROOT = '/Users/example/Ink'

function renderAgent(
  contextPrompt: string | undefined = undefined,
  permissionMode: 'safe' | 'power_user' = 'safe',
  sessionId?: string,
) {
  return renderHook(
    ({ context }) => useCliAiAgent(DOCUMENT_ROOT, [DOCUMENT_ROOT, '/Users/luca/Brian'], context, undefined, {
      agent: 'codex',
      agentReady: true,
      permissionMode,
      sessionId,
    }),
    { initialProps: { context: contextPrompt } },
  )
}

describe('useCliAiAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetAgentDocsPath.mockResolvedValue('/app/agent-docs')
    resetAiWorkspaceSessionStoreForTests()
    mockStreamAiAgent.mockImplementation(async ({ callbacks }) => {
      callbacks.onText('reply')
      callbacks.onDone()
    })
  })

  it('uses the latest context prompt when sending a message', async () => {
    const { result, rerender } = renderAgent()
    const firstSendMessage = result.current.sendMessage

    rerender({ context: 'You are viewing note with body: Hello world' })

    await act(async () => {
      await result.current.sendMessage('What does this note contain?')
    })

    expect(result.current.sendMessage).not.toBe(firstSendMessage)
    expect(mockBuildAgentSystemPrompt).toHaveBeenCalledWith({
      agent: 'codex',
      agentDocsPath: '/app/agent-docs',
      permissionMode: 'safe',
      allowedRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'],
      writableRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'],
      documentContext: 'You are viewing note with body: Hello world',
    })
    expect(mockStreamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
      systemPrompt: 'default-system-prompt',
    }))
  })

  it('forwards the current permission mode to the stream request', async () => {
    const { result } = renderAgent(undefined, 'power_user')

    await act(async () => {
      await result.current.sendMessage('Use the local tools')
    })

    expect(mockStreamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
      permissionMode: 'power_user',
    }))
  })

  it('forwards active document roots to the stream request', async () => {
    const { result } = renderAgent()

    await act(async () => {
      await result.current.sendMessage('Search all active vaults')
    })

    expect(mockStreamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
      documentRootPath: DOCUMENT_ROOT,
      allowedRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'], writableRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'],
    }))
  })

  it.each([undefined, 'scoped-chat'])('keeps the first document scope until a new chat (%s)', async (sessionId) => {
    const roots = ['/first']
    const { result, rerender } = renderHook(
      ({ root, directories }) => useCliAiAgent(root, directories, undefined, undefined, {
        agent: 'codex', agentReady: true, permissionMode: 'safe', sessionId,
      }),
      { initialProps: { root: '/first', directories: roots } },
    )
    await act(async () => { await result.current.sendMessage('First message') })
    roots.push('/injected')
    rerender({ root: '/second', directories: ['/second', '/third'] })
    await act(async () => { await result.current.sendMessage('Continue') })
    expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
      documentRootPath: '/first', allowedRoots: ['/first'], writableRoots: ['/first'],
    }))

    act(() => { result.current.clearConversation() })
    await act(async () => { await result.current.sendMessage('New conversation') })
    expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
      documentRootPath: '/second', allowedRoots: ['/second', '/third'], writableRoots: ['/second', '/third'],
    }))
  })

  it('retains the conversation scope after remounting in another selected folder', async () => {
    const first = renderAgent(undefined, 'safe', 'scope-restored')
    await act(async () => { await first.result.current.sendMessage('First message') })
    first.unmount()
    const second = renderHook(() => useCliAiAgent('/other', ['/other'], undefined, undefined, {
      agent: 'codex', agentReady: true, permissionMode: 'safe', sessionId: 'scope-restored',
    }))
    await act(async () => { await second.result.current.sendMessage('Continue here') })
    expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
      documentRootPath: DOCUMENT_ROOT, allowedRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'], writableRoots: [DOCUMENT_ROOT, '/Users/luca/Brian'],
    }))
  })

  it.each([undefined, 'file-scope'])('keeps exact-file read/write scope separate from directory navigation (%s)', async sessionId => {
    const initial = { documentRootPath: '/chosen', allowedRoots: ['/chosen/read.md', '/chosen/edit.md'], writableRoots: ['/chosen/edit.md'] }
    const { result, rerender } = renderHook(
      ({ documentScope }) => useCliAiAgent('/navigation', ['/navigation'], undefined, undefined, {
        agent: 'codex', agentReady: true, permissionMode: 'safe', documentScope, sessionId,
      }),
      { initialProps: { documentScope: initial } },
    )
    await act(async () => { await result.current.sendMessage('Review') })
    initial.writableRoots.push('/injected')
    rerender({ documentScope: { documentRootPath: '/next', allowedRoots: ['/next/other.md'], writableRoots: [] } })
    await act(async () => { await result.current.sendMessage('Continue') })
    expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
      documentRootPath: '/chosen', allowedRoots: ['/chosen/read.md', '/chosen/edit.md'], writableRoots: ['/chosen/edit.md'],
    }))
    act(() => { result.current.clearConversation() })
    await act(async () => { await result.current.sendMessage('New conversation') })
    expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
      documentRootPath: '/next', allowedRoots: ['/next/other.md'], writableRoots: [],
    }))
  })

  it('does not turn a context directory into implicit grants', async () => {
    const { result } = renderHook(() => useCliAiAgent('/context', undefined, undefined, undefined, {
      agent: 'codex', agentReady: true, permissionMode: 'safe',
    }))
    await act(async () => { await result.current.sendMessage('Discuss') })
    expect(mockStreamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
      documentRootPath: '/context', allowedRoots: [], writableRoots: [],
    }))
  })

  it('reports changed files against the frozen root after navigation changes', async () => {
    const onFileCreated = vi.fn()
    const { result, rerender } = renderHook(
      ({ root }) => useCliAiAgent(root, [root], undefined, { onFileCreated }, {
        agent: 'codex', agentReady: true, permissionMode: 'safe',
      }),
      { initialProps: { root: '/first' } },
    )
    await act(async () => { await result.current.sendMessage('Start here') })
    rerender({ root: '/second' })
    mockStreamAiAgent.mockImplementation(async ({ callbacks }) => {
      callbacks.onToolStart('Write', 'write-1', JSON.stringify({ file_path: '/first/new.md' }))
      callbacks.onToolDone('write-1')
      callbacks.onDone()
    })
    await act(async () => { await result.current.sendMessage('Create a document') })
    expect(onFileCreated).toHaveBeenCalledWith('/first/new.md')
  })

  it.each([{ ready: false, prompt: 'Help' }, { ready: true, prompt: '   ' }])(
    'does not capture a scope before an eligible request (%j)', async ({ ready, prompt }) => {
      const { result, rerender } = renderHook(
        ({ root, available }) => useCliAiAgent(root, [root], undefined, undefined, {
          agent: 'codex', agentReady: available, permissionMode: 'safe', sessionId: 'not-started',
        }),
        { initialProps: { root: '/first', available: ready } },
      )
      await act(async () => { await result.current.sendMessage(prompt) })
      expect(mockStreamAiAgent).not.toHaveBeenCalled()
      rerender({ root: '/second', available: true })
      await act(async () => { await result.current.sendMessage('Start now') })
      expect(mockStreamAiAgent).toHaveBeenLastCalledWith(expect.objectContaining({
        documentRootPath: '/second', allowedRoots: ['/second'], writableRoots: ['/second'],
      }))
    },
  )

  it('adds local transcript markers without sending them as chat history', async () => {
    const { result } = renderAgent()

    act(() => {
      result.current.addLocalMarker('AI permission mode changed to Power User. It will apply to the next message.')
    })

    await act(async () => {
      await result.current.sendMessage('Continue')
    })

    expect(result.current.messages[0]).toEqual(expect.objectContaining({
      localMarker: 'AI permission mode changed to Power User. It will apply to the next message.',
    }))
    expect(mockStreamAiAgent).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Continue',
    }))
  })

  it('embeds completed conversation history and clears it for a fresh chat', async () => {
    let responseNumber = 0
    mockStreamAiAgent.mockImplementation(async ({ callbacks }) => {
      responseNumber += 1
      callbacks.onText(`Response ${responseNumber}`)
      callbacks.onDone()
    })

    const { result } = renderAgent()

    await act(async () => { await result.current.sendMessage('Q1') })
    await act(async () => { await result.current.sendMessage('Q2') })

    const secondMessage = mockStreamAiAgent.mock.calls[1][0].message
    expect(secondMessage).toMatch(/<conversation_history>/u)
    expect(secondMessage).toContain('Q1')
    expect(secondMessage).toContain('Response 1')
    expect(secondMessage).toContain('Q2')

    act(() => { result.current.clearConversation() })
    await act(async () => { await result.current.sendMessage('fresh start') })

    const freshMessage = mockStreamAiAgent.mock.calls[2][0].message
    expect(freshMessage).toBe('fresh start')
    expect(freshMessage).not.toMatch(/<conversation_history>/u)
  })

  it('restores workspace session messages after remounting the same chat', async () => {
    const firstSession = renderAgent(undefined, 'safe', 'chat-1')

    await act(async () => { await firstSession.result.current.sendMessage('Remember this') })
    expect(firstSession.result.current.messages).toEqual([expect.objectContaining({
      userMessage: 'Remember this',
      response: 'reply',
    })])

    firstSession.unmount()
    const secondSession = renderAgent(undefined, 'safe', 'chat-1')

    expect(secondSession.result.current.messages).toEqual([expect.objectContaining({
      userMessage: 'Remember this',
      response: 'reply',
    })])
  })

  it('regenerates a selected message without duplicating the old response', async () => {
    let responseNumber = 0
    mockStreamAiAgent.mockImplementation(async ({ callbacks }) => {
      responseNumber += 1
      callbacks.onText(`Response ${responseNumber}`)
      callbacks.onDone()
    })
    const { result } = renderAgent()

    await act(async () => { await result.current.sendMessage('Q1') })
    await act(async () => { await result.current.sendMessage('Q2') })
    const messageId = result.current.messages[1]?.id ?? ''

    await act(async () => { await result.current.regenerateMessage(messageId) })

    expect(result.current.messages).toEqual([
      expect.objectContaining({ userMessage: 'Q1', response: 'Response 1' }),
      expect.objectContaining({ userMessage: 'Q2', response: 'Response 3' }),
    ])
    expect(result.current.messages).toHaveLength(2)
  })

  it('clones a workspace session through a selected message', async () => {
    const sourceSession = renderAgent(undefined, 'safe', 'chat-source')

    await act(async () => { await sourceSession.result.current.sendMessage('First') })
    await act(async () => { await sourceSession.result.current.sendMessage('Second') })
    const firstMessageId = sourceSession.result.current.messages[0]?.id ?? ''
    expect(firstMessageId).not.toBe('')

    cloneAiWorkspaceSessionUntilMessage('chat-source', 'chat-fork', firstMessageId)
    const forkSession = renderAgent(undefined, 'safe', 'chat-fork')

    expect(forkSession.result.current.messages).toEqual([
      expect.objectContaining({ userMessage: 'First', response: 'reply' }),
    ])
  })

  it('adds a local response instead of streaming when the selected agent is unavailable', async () => {
    const { result } = renderHook(() => useCliAiAgent(DOCUMENT_ROOT, undefined, undefined, undefined, {
      agent: 'codex',
      agentReady: false,
      permissionMode: 'safe',
    }))

    await act(async () => {
      await result.current.sendMessage('Help')
    })

    expect(mockStreamAiAgent).not.toHaveBeenCalled()
    expect(result.current.messages).toEqual([expect.objectContaining({
      userMessage: 'Help',
      response: 'Codex is not available on this machine. Install it or switch the default AI agent in Settings.',
    })])
  })
it('keeps a local conversation owner stable until the conversation is cleared', async () => {
  const { result } = renderAgent()
  await act(async () => { await result.current.sendMessage('First') })
  await act(async () => { await result.current.sendMessage('Second') })
  const first = mockStreamAiAgent.mock.calls[0][0].conversationId
  expect(first).toEqual(expect.any(String))
  expect(mockStreamAiAgent.mock.calls[1][0].conversationId).toBe(first)
  act(() => { result.current.clearConversation() })
  await act(async () => { await result.current.sendMessage('Fresh') })
  expect(mockStreamAiAgent.mock.calls[2][0].conversationId).not.toBe(first)
})

it('does not start a cleared conversation after asynchronous context preparation', async () => {
  let resolveDocs: ((path: string) => void) | undefined
  mockGetAgentDocsPath.mockImplementation(() => new Promise<string>(resolve => { resolveDocs = resolve }))
  const { result } = renderAgent()
  let pending: Promise<void> | undefined
  act(() => { pending = result.current.sendMessage('Pending') })
  act(() => { result.current.clearConversation() })
  await act(async () => { resolveDocs?.('/docs'); await pending })
  expect(mockStreamAiAgent).not.toHaveBeenCalled()
})

})
