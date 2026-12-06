import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatMessageWithHistory } from './ai-chat'

const {
  getAiAgentDefinitionMock,
  invokeMock,
  isTauriState,
  listenMock,
} = vi.hoisted(() => ({
  getAiAgentDefinitionMock: vi.fn((agent: string) => ({
    label: agent === 'codex' ? 'Codex' : agent === 'pi' ? 'Pi' : 'Claude Code',
  })),
  invokeMock: vi.fn(),
  isTauriState: { value: false },
  listenMock: vi.fn(),
}))

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getCurrentWebviewWindow: () => ({ label: 'native-test-window' }),
}))

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => isTauriState.value,
}))

vi.mock('../lib/aiAgents', () => ({
  getAiAgentDefinition: getAiAgentDefinitionMock,
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: listenMock,
}))

import { streamAiAgent } from './streamAiAgent'

const STREAM_EVENT_NAME_PATTERN = /^ai-agent-stream-/

function createCallbacks() {
  return {
    onText: vi.fn(),
    onThinking: vi.fn(),
    onToolStart: vi.fn(),
    onToolDone: vi.fn(),
    onError: vi.fn(),
    onDone: vi.fn(),
  }
}

describe('streamAiAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isTauriState.value = false
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the mock response when Tauri is unavailable', async () => {
    vi.useFakeTimers()
    const callbacks = createCallbacks()

    const promise = streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'codex',
      message: formatMessageWithHistory([{ role: 'user', content: 'first', id: 'first' }], 'latest'),
      documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'],
      callbacks,
    })

    await vi.advanceTimersByTimeAsync(300)
    await promise

    expect(callbacks.onText).toHaveBeenCalledWith(
      '[mock-codex turns=2] You asked: "latest" — This note is related to [[Build Ink App]] and [[Matteo Cellini]].',
    )
    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(listenMock).not.toHaveBeenCalled()
    expect(invokeMock).not.toHaveBeenCalled()
  })

  it('forwards streamed Tauri events and invokes the backend request', async () => {
    isTauriState.value = true
    const unlistenMock = vi.fn()
    let listenedEventName = ''
    let eventHandler: ((event: { payload: unknown }) => void) | undefined

    listenMock.mockImplementation(async (eventName: string, handler: typeof eventHandler) => {
      listenedEventName = eventName
      eventHandler = handler
      return unlistenMock
    })
    invokeMock.mockImplementation(async () => {
      eventHandler?.({ payload: { kind: 'Init', session_id: 'session-1' } })
      eventHandler?.({ payload: { kind: 'ThinkingDelta', text: 'thinking...' } })
      eventHandler?.({ payload: { kind: 'TextDelta', text: 'answer' } })
      eventHandler?.({ payload: { kind: 'ToolStart', tool_name: 'Write', tool_id: 'tool-1', input: '{"path":"/vault/note.md"}' } })
      eventHandler?.({ payload: { kind: 'ToolDone', tool_id: 'tool-1', output: 'saved' } })
      eventHandler?.({ payload: { kind: 'Done' } })
      return 'session-1'
    })

    const callbacks = createCallbacks()

    const promise = streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'claude_code',
      model: 'sonnet',
      message: 'Explain this',
      systemPrompt: 'SYSTEM',
      documentRootPath: '/context',
      allowedRoots: ['/documents/read-only.md', '/editable'],
      writableRoots: ['/editable'],
      permissionMode: 'power_user',
      callbacks,
    })

    await promise

    expect(listenMock).toHaveBeenCalledWith(expect.stringMatching(STREAM_EVENT_NAME_PATTERN), expect.any(Function), { target: { kind: 'WebviewWindow', label: 'native-test-window' } })
    expect(invokeMock).toHaveBeenCalledWith('stream_ai_agent', {
      conversationId: 'conversation-a',
      request: {
        agent: 'claude_code',
        model: 'sonnet',
        message: 'Explain this',
        system_prompt: 'SYSTEM',
        document_root_path: '/context',
        allowed_roots: ['/documents/read-only.md', '/editable'],
        writable_roots: ['/editable'],
        permission_mode: 'power_user',
        event_name: listenedEventName,
      },
    })
    expect(callbacks.onThinking).toHaveBeenCalledWith('thinking...')
    expect(callbacks.onText).toHaveBeenCalledWith('answer')
    expect(callbacks.onToolStart).toHaveBeenCalledWith('Write', 'tool-1', '{"path":"/vault/note.md"}')
    expect(callbacks.onToolDone).toHaveBeenCalledWith('tool-1', 'saved')
    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(unlistenMock).toHaveBeenCalledTimes(1)
  })

  it('copies permission lists before asynchronous native setup', async () => {
    isTauriState.value = true
    listenMock.mockResolvedValue(vi.fn())
    invokeMock.mockResolvedValue('session')
    const allowedRoots = ['/read.md']
    const writableRoots: string[] = []
    const pending = streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'codex', message: 'Read', documentRootPath: '/context',
      allowedRoots, writableRoots, callbacks: createCallbacks(),
    })
    allowedRoots.push('/injected')
    writableRoots.push('/injected')
    await pending
    expect(invokeMock).toHaveBeenCalledWith('stream_ai_agent', {
      conversationId: 'conversation-a',
      request: expect.objectContaining({ allowed_roots: ['/read.md'], writable_roots: [] }),
    })
  })

  it('surfaces backend invocation failures and still closes the stream', async () => {
    isTauriState.value = true
    const unlistenMock = vi.fn()

    listenMock.mockResolvedValue(unlistenMock)
    invokeMock.mockRejectedValue(new Error('backend boom'))

    const callbacks = createCallbacks()

    await streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'codex',
      message: 'Explain this',
      documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'],
      callbacks,
    })

    expect(callbacks.onError).toHaveBeenCalledWith('backend boom')
    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(unlistenMock).toHaveBeenCalledTimes(1)
  })

  it('swallows stale native listener cleanup failures after a stream finishes', async () => {
    isTauriState.value = true
    const unlistenMock = vi.fn(() => {
      throw new TypeError("undefined is not an object (evaluating 'listeners[eventId].handlerId')")
    })

    listenMock.mockResolvedValue(unlistenMock)
    invokeMock.mockResolvedValue('session')

    const callbacks = createCallbacks()

    await expect(streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'codex',
      message: 'Explain this',
      documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'],
      callbacks,
    })).resolves.toBeUndefined()

    await vi.dynamicImportSettled()

    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(unlistenMock).toHaveBeenCalledTimes(1)
  })

  it('closes the stream when the backend returns before a done event is observed', async () => {
    isTauriState.value = true
    const unlistenMock = vi.fn()
    let eventHandler: ((event: { payload: unknown }) => void) | undefined

    listenMock.mockImplementation(async (_eventName: string, handler: typeof eventHandler) => {
      eventHandler = handler
      return unlistenMock
    })
    invokeMock.mockImplementation(async () => {
      eventHandler?.({ payload: { kind: 'TextDelta', text: 'done' } })
      return 'session-2'
    })

    const callbacks = createCallbacks()

    await streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'claude_code',
      message: 'Reply with done',
      documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'],
      callbacks,
    })

    expect(callbacks.onText).toHaveBeenCalledWith('done')
    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(unlistenMock).toHaveBeenCalledTimes(1)
  })

  it('aborts the active native stream by scoped event name', async () => {
    isTauriState.value = true
    const controller = new AbortController()
    const unlistenMock = vi.fn()
    let listenedEventName = ''
    let finishStream: ((value: string) => void) | undefined

    listenMock.mockImplementation(async (eventName: string) => {
      listenedEventName = eventName
      return unlistenMock
    })
    invokeMock.mockImplementation(async (command: string) => {
      if (command === 'abort_ai_agent_stream') return true
      return new Promise<string>((resolve) => { finishStream = resolve })
    })

    const callbacks = createCallbacks()
    const promise = streamAiAgent({
      conversationId: 'conversation-a',
      agent: 'codex',
      message: 'Stop this',
      documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'],
      callbacks,
      signal: controller.signal,
    })
    await vi.waitFor(() => {
      expect(finishStream).toBeDefined()
    })

    controller.abort()
    await Promise.resolve()
    finishStream?.('session-1')
    await promise

    expect(invokeMock).toHaveBeenCalledWith('abort_ai_agent_stream', {
      conversationId: 'conversation-a',
      eventName: listenedEventName,
    })
    expect(callbacks.onDone).toHaveBeenCalledTimes(1)
    expect(unlistenMock).toHaveBeenCalledTimes(1)
  })

  it('uses a fresh request-scoped event channel for each stream', async () => {
    isTauriState.value = true
    const handlers = new Map<string, (event: { payload: unknown }) => void>()
    const eventNames: string[] = []

    listenMock.mockImplementation(async (eventName: string, handler: (event: { payload: unknown }) => void) => {
      handlers.set(eventName, handler)
      return vi.fn()
    })
    invokeMock.mockImplementation(async (_command: string, args: { request: { event_name: string; message: string } }) => {
      eventNames.push(args.request.event_name)
      const handler = handlers.get(args.request.event_name)
      handler?.({ payload: { kind: 'TextDelta', text: args.request.message } })
      handler?.({ payload: { kind: 'Done' } })
      return args.request.event_name
    })

    const first = createCallbacks()
    const second = createCallbacks()

    await streamAiAgent({conversationId: 'conversation-a',  agent: 'codex', message: 'first response', documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'], callbacks: first })
    await streamAiAgent({conversationId: 'conversation-a',  agent: 'codex', message: 'second response', documentRootPath: '/vault', allowedRoots: ['/vault'], writableRoots: ['/vault'], callbacks: second })

    expect([...handlers.keys()]).toHaveLength(2)
    expect(new Set(eventNames).size).toBe(2)
    expect(first.onText).toHaveBeenCalledWith('first response')
    expect(first.onText).not.toHaveBeenCalledWith('second response')
    expect(second.onText).toHaveBeenCalledWith('second response')
    expect(second.onText).not.toHaveBeenCalledWith('first response')
  })
})
