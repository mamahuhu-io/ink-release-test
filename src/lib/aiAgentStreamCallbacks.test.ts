import { readFileSync } from 'node:fs'
import { beforeEach, expect, it, vi } from 'vitest'
import type { AgentStatus, AiAgentMessage } from './aiAgentConversation'

const { detectFileOperationMock, trackEventMock } = vi.hoisted(() => ({
  detectFileOperationMock: vi.fn(),
  trackEventMock: vi.fn(),
}))

vi.mock('./aiAgentFileOperations', async (importOriginal) => ({
  ...await importOriginal<typeof import('./aiAgentFileOperations')>(),
  detectFileOperation: detectFileOperationMock,
}))

vi.mock('./telemetry', () => ({
  trackEvent: trackEventMock,
}))

import { createStreamCallbacks } from './aiAgentStreamCallbacks'
import { translate, loadLocale } from './i18n'

function createMessageStore(initialMessages: AiAgentMessage[]) {
  let messages = initialMessages

  return {
    getMessages: () => messages,
    setMessages: (next: AiAgentMessage[] | ((current: AiAgentMessage[]) => AiAgentMessage[])) => {
      messages = typeof next === 'function' ? next(messages) : next
    },
  }
}

function createStatusStore(initialStatus: AgentStatus = 'idle') {
  let status = initialStatus

  return {
    getStatus: () => status,
    setStatus: (next: AgentStatus | ((current: AgentStatus) => AgentStatus)) => {
      status = typeof next === 'function' ? next(status) : next
    },
  }
}

function createStreamFixture(initialMessages: AiAgentMessage[], initialStatus: AgentStatus = 'idle', response = '', options: { agent?: 'opencode'; locale?: 'zh-CN' } = {}) {
  const messages = createMessageStore(initialMessages)
  const status = createStatusStore(initialStatus)
  const fileCallbacks = { onDocumentFilesChanged: vi.fn() }
  const responseAccRef = { current: response }
  const toolInputMapRef = { current: new Map<string, { tool: string; input?: string }>() }
  const callbacks = createStreamCallbacks({
    agent: 'claude_code', ...options, messageId: 'msg-1', documentRootPath: '/vault',
    setMessages: messages.setMessages, setStatus: status.setStatus,
    abortRef: { current: { aborted: false } }, responseAccRef, toolInputMapRef,
    fileCallbacksRef: { current: fileCallbacks },
  })
  return { messages, status, fileCallbacks, responseAccRef, toolInputMapRef, callbacks }
}

beforeEach(() => {
  vi.clearAllMocks()
  trackEventMock.mockClear()
})

it('handles the happy-path lifecycle and refreshes the document root at the end', () => {
  const { messages, status, fileCallbacks, responseAccRef, toolInputMapRef, callbacks } = createStreamFixture([
    { id: 'msg-1', userMessage: 'Question', actions: [], isStreaming: true },
  ])

  callbacks.onThinking('step 1')
  callbacks.onText('Hello')
  callbacks.onToolStart('Write', 'tool-1', '{"path":"/vault/note.md"}')
  callbacks.onToolStart('Write', 'tool-1')
  callbacks.onToolDone('tool-1', 'saved')
  callbacks.onDone()

  expect(status.getStatus()).toBe('done')
  expect(responseAccRef.current).toBe('Hello')
  expect(toolInputMapRef.current.get('tool-1')).toEqual({
    tool: 'Write',
    input: '{"path":"/vault/note.md"}',
  })
  expect(detectFileOperationMock).toHaveBeenCalledWith({
    toolName: 'Write',
    input: '{"path":"/vault/note.md"}',
    documentRootPath: '/vault',
    callbacks: fileCallbacks,
  })
  expect(fileCallbacks.onDocumentFilesChanged).toHaveBeenCalledTimes(1)
  expect(trackEventMock).toHaveBeenCalledWith('ai_agent_response_completed', {
    agent: 'claude_code',
    had_text: 1,
    tool_count: 1,
  })
  expect(messages.getMessages()).toEqual([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [{
        tool: 'Write',
        toolId: 'tool-1',
        label: 'Wrote file',
        status: 'done',
        input: '{"path":"/vault/note.md"}',
        output: 'saved',
      }],
      isStreaming: false,
      reasoning: 'step 1',
      reasoningDone: true,
      response: 'Hello',
    },
  ])
})

it('truncates large tool output retained in message history', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [],
      isStreaming: true,
    },
  ])
  const callbacks = createStreamCallbacks({
    agent: 'claude_code',
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: createStatusStore().setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onToolStart('Bash', 'tool-1')
  callbacks.onToolDone('tool-1', 'x'.repeat(20_050))

  const output = messages.getMessages()[0].actions[0].output
  expect(output?.length).toBeLessThan(20_050)
  expect(output).toContain('[Tool output truncated: 50 chars omitted]')
})

it('keeps failed MCP create_document results from reporting a created file', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Create a verification note',
      actions: [],
      isStreaming: true,
    },
  ])
  const fileCallbacks = {
    onFileCreated: vi.fn(),
    onDocumentFilesChanged: vi.fn(),
  }
  const callbacks = createStreamCallbacks({
    agent: 'pi',
    messageId: 'msg-1',
    documentRootPath: String.raw`H:\Notes`,
    setMessages: messages.setMessages,
    setStatus: createStatusStore().setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: fileCallbacks },
  })
  const output = JSON.stringify({
    content: [{
      type: 'text',
      text: 'Error: Failed to create H:/Notes/test-tool-verification.md: Access is denied',
    }],
    isError: true,
  })

  callbacks.onToolStart(
    'create_document',
    'tool-1',
    JSON.stringify({ path: 'H:/Notes/test-tool-verification.md' }),
  )
  callbacks.onToolDone('tool-1', output)

  expect(detectFileOperationMock).not.toHaveBeenCalled()
  expect(fileCallbacks.onFileCreated).not.toHaveBeenCalled()
  expect(fileCallbacks.onDocumentFilesChanged).not.toHaveBeenCalled()
  expect(messages.getMessages()[0].actions[0]).toMatchObject({
    tool: 'create_document',
    toolId: 'tool-1',
    status: 'error',
    output,
  })
})

it('repairs missing sentence boundaries between streamed text chunks', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [],
      isStreaming: true,
    },
  ])
  const responseAccRef = { current: '' }

  const callbacks = createStreamCallbacks({
    agent: 'claude_code',
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: createStatusStore().setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef,
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onText("I'll create the Project note now.")
  callbacks.onText('Created [[Ink Mobile]] as a Project note with a relation to [[frontend]].')
  callbacks.onText('It covers three tech stack paths.')
  callbacks.onDone()

  expect(messages.getMessages()[0].response).toBe(
    "I'll create the Project note now. Created [[Ink Mobile]] as a Project note with a relation to [[frontend]]. It covers three tech stack paths.",
  )
})

it('keeps response normalization compatible with WebKit regex syntax support', () => {
  const source = readFileSync('src/lib/aiAgentStreamCallbacks.ts', 'utf8')

  expect(source).not.toMatch(/\(\?<[!=]/u)
})

it('marks pending actions as failed when the stream errors', () => {
  const { messages, status, callbacks } = createStreamFixture([
    {
      id: 'msg-1', userMessage: 'Question', isStreaming: true,
      actions: [{ tool: 'Bash', toolId: 'tool-1', label: 'Ran shell command', status: 'pending' }],
    },
  ], 'thinking', 'Partial reply')

  callbacks.onError('boom')
  callbacks.onDone()

  expect(status.getStatus()).toBe('error')
  expect(trackEventMock).toHaveBeenCalledWith('ai_agent_response_failed', {
    agent: 'claude_code',
    error_kind: 'stream_error',
    had_partial_response: 1,
    tool_count: 0,
  })
  expect(messages.getMessages()).toEqual([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [{
        tool: 'Bash',
        toolId: 'tool-1',
        label: 'Ran shell command',
        status: 'error',
      }],
      isStreaming: false,
      reasoningDone: true,
      response: 'Partial reply\n\nError: boom',
    },
  ])
  expect(trackEventMock).not.toHaveBeenCalledWith('ai_agent_response_completed', expect.anything())
})

it.each([
  ['en', 'Codex could not write to the active document folder. Document Safe uses a read-only Codex sandbox; switch to Power User for shell-backed local writes, or verify the selected document folder is writable and retry. Writes outside the authorized document folders remain blocked.'],
  ['zh-CN', 'Codex 无法写入当前文档文件夹。文档安全模式使用只读的 Codex 沙箱；如需通过 Shell 在本地写入，请切换到高级用户，或检查所选文档文件夹是否可写后重试。授权文档文件夹之外的写入仍被阻止。'],
] as const)('localizes Codex permission payloads in %s while preserving partial replies', (locale, explanation) => {
  const messages = createMessageStore([
    { id: 'msg-1', userMessage: 'Question', actions: [], isStreaming: true },
  ])
  const status = createStatusStore()
  const callbacks = createStreamCallbacks({
    agent: 'codex',
    locale,
    messageId: 'msg-1',
    documentRootPath: '/documents',
    setMessages: messages.setMessages,
    setStatus: status.setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: 'Partial reply' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onError('ink:i18n-error:{"key":"ai.error.codex.writePermission"}')

  expect(status.getStatus()).toBe('error')
  expect(messages.getMessages()[0]).toMatchObject({
    response: `Partial reply\n\nError: ${explanation}`,
    isStreaming: false,
    reasoningDone: true,
  })
  expect(trackEventMock).not.toHaveBeenCalledWith('ai_agent_response_completed', expect.anything())
})

it.each([
  ['en', 'GitHub Copilot CLI is not ready. Run `copilot login` in your terminal, then run `copilot` from this document folder and trust it before retrying in Ink.'],
  ['zh-CN', 'GitHub Copilot CLI 尚未就绪。请在终端中运行 `copilot login`，然后在此文档文件夹中运行 `copilot` 并将该文件夹设为受信任，再在 Ink 中重试。'],
] as const)('localizes Copilot setup payloads in %s while preserving partial replies', (locale, explanation) => {
  const messages = createMessageStore([
    { id: 'msg-1', userMessage: 'Question', actions: [], isStreaming: true },
  ])
  const status = createStatusStore()
  const callbacks = createStreamCallbacks({
    agent: 'copilot',
    locale,
    messageId: 'msg-1',
    documentRootPath: '/documents',
    setMessages: messages.setMessages,
    setStatus: status.setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: 'Partial reply' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onError('ink:i18n-error:{"key":"ai.error.copilot.notReady"}')
  callbacks.onDone()

  expect(status.getStatus()).toBe('error')
  expect(messages.getMessages()[0]).toMatchObject({
    response: `Partial reply\n\nError: ${explanation}`,
    isStreaming: false,
    reasoningDone: true,
  })
  expect(trackEventMock).not.toHaveBeenCalledWith('ai_agent_response_completed', expect.anything())
})

it('localizes Pi empty-output stream errors with diagnostic output', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [],
      isStreaming: true,
    },
  ])
  const diagnosticOutput = 'npm warn exec installing pi-mcp-adapter'
  const callbacks = createStreamCallbacks({
    agent: 'pi',
    locale: 'it-IT',
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: createStatusStore().setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onError(`ink:i18n-error:${JSON.stringify({
    key: 'ai.error.pi.emptyOutputWithDiagnostic',
    values: { diagnostic_output: diagnosticOutput },
  })}`)

  expect(messages.getMessages()[0].response).toBe(
    `Error: ${translate('it-IT', 'ai.error.pi.emptyOutputWithDiagnostic', { diagnostic_output: diagnosticOutput })}`,
  )
})

it.each([
  ['claude_code', 'Claude Code finished without returning a reply.'],
  ['pi', 'Pi finished without returning a reply.'],
] as const)('uses the %s label for empty stream responses', (agent, response) => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: '/exit',
      actions: [],
      isStreaming: true,
    },
  ])
  const status = createStatusStore('thinking')

  const callbacks = createStreamCallbacks({
    agent,
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: status.setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onDone()

  expect(status.getStatus()).toBe('done')
  expect(trackEventMock).toHaveBeenCalledWith('ai_agent_response_completed', {
    agent,
    had_text: 0,
    tool_count: 0,
  })
  expect(messages.getMessages()).toEqual([
    {
      id: 'msg-1',
      userMessage: '/exit',
      actions: [],
      isStreaming: false,
      reasoningDone: true,
      response,
    },
  ])
})

it('gives OpenCode an actionable empty-response message', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Summarize the current note',
      actions: [],
      isStreaming: true,
    },
  ])
  const status = createStatusStore('thinking')

  const callbacks = createStreamCallbacks({
    agent: 'opencode',
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: status.setStatus,
    abortRef: { current: { aborted: false } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: undefined },
  })

  callbacks.onDone()

  expect(status.getStatus()).toBe('done')
  expect(messages.getMessages()[0].response).toContain('OpenCode returned no assistant text')
  expect(messages.getMessages()[0].response).toContain('provider/model context limit')
  expect(messages.getMessages()[0].response).not.toContain('finished without returning a reply')
})

it('ignores stream events after the request has been aborted', () => {
  const messages = createMessageStore([
    {
      id: 'msg-1',
      userMessage: 'Question',
      actions: [],
      isStreaming: true,
    },
  ])
  const status = createStatusStore('thinking')
  const fileCallbacks = { onDocumentFilesChanged: vi.fn() }

  const callbacks = createStreamCallbacks({
    agent: 'claude_code',
    messageId: 'msg-1',
    documentRootPath: '/vault',
    setMessages: messages.setMessages,
    setStatus: status.setStatus,
    abortRef: { current: { aborted: true } },
    responseAccRef: { current: '' },
    toolInputMapRef: { current: new Map() },
    fileCallbacksRef: { current: fileCallbacks },
  })

  callbacks.onThinking('ignored')
  callbacks.onText('ignored')
  callbacks.onToolStart('Write', 'tool-1', '{"path":"/vault/note.md"}')
  callbacks.onToolDone('tool-1', 'saved')
  callbacks.onError('boom')
  callbacks.onDone()

  expect(status.getStatus()).toBe('thinking')
  expect(messages.getMessages()[0]).toEqual({
    id: 'msg-1',
    userMessage: 'Question',
    actions: [],
    isStreaming: true,
  })
  expect(fileCallbacks.onDocumentFilesChanged).not.toHaveBeenCalled()
  expect(detectFileOperationMock).not.toHaveBeenCalled()
})


it.each([
  { options: { agent: 'opencode' as const }, text: 'compact document snapshot' },
  { options: { agent: 'opencode' as const, locale: 'zh-CN' as const }, text: 'OpenCode 未返回回复文本。' },
  { options: { locale: 'zh-CN' as const }, text: 'Claude Code 未返回任何回复。' },
])('localizes application empty replies using document terminology: $text', async ({ options, text }) => {
  await loadLocale('zh-CN')
  const initial = [{ id: 'msg-1', userMessage: 'Help', actions: [], isStreaming: true }]
  const fixture = createStreamFixture(initial, 'thinking', '', options)
  fixture.callbacks.onDone()
  expect(fixture.messages.getMessages()[0].response).toContain(text)
  const content = 'My notes and [[Note]] must stay unchanged.'
  const withReply = createStreamFixture(initial, 'thinking', content, options)
  withReply.callbacks.onDone()
  expect(withReply.messages.getMessages()[0].response).toBe(content)
})
