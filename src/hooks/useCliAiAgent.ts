import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AiAgentId } from '../lib/aiAgents'
import type { AiAgentPermissionMode } from '../lib/aiAgentPermissionMode'
import type { AiTarget } from '../lib/aiTargets'
import type { AppLocale } from '../lib/i18n'
import { getAgentDocsPath } from '../lib/agentDocsPath'
import type { DocumentReference } from '../utils/ai-context'
import { normalizeFilePathSeparators } from '../utils/filePathIdentity'
import { createScopedStreamEventName } from '../utils/aiStreamEvents'
import type {
  AgentStatus,
  AiAgentMessage,
} from '../lib/aiAgentConversation'
import type { AgentFileCallbacks } from '../lib/aiAgentFileOperations'
import {
  addAgentLocalMarker,
  clearAgentConversation,
  regenerateAgentMessage,
  sendAgentMessage,
  stopAgentMessage,
  type AiAgentSessionRuntime,
} from '../lib/aiAgentSession'
import type { ToolInvocation } from '../lib/aiAgentMessageState'
import {
  aiWorkspaceSessionDispatchers,
  aiWorkspaceSessionSnapshot,
  subscribeAiWorkspaceSession,
  captureAiWorkspaceSessionDocumentScope,
  copyAiConversationDocumentScope,
  resetAiWorkspaceSession,
  type AiConversationDocumentScope,
} from '../lib/aiWorkspaceSessionStore'

export type { AgentFileCallbacks } from '../lib/aiAgentFileOperations'
export type { AgentStatus } from '../lib/aiAgentConversation'
export type { AiAgentMessage } from '../lib/aiAgentConversation'

interface UseCliAiAgentOptions {
  agent: AiAgentId
  model?: string
  target?: AiTarget
  locale?: AppLocale
  agentReady: boolean
  permissionMode: AiAgentPermissionMode
  sessionId?: string
  documentScope?: AiConversationDocumentScope
}

interface UseCliAiAgentRuntime extends AiAgentSessionRuntime {
  messages: AiAgentMessage[]
  setMessages: Dispatch<SetStateAction<AiAgentMessage[]>>
  status: AgentStatus
  setStatus: Dispatch<SetStateAction<AgentStatus>>
  messagesRef: MutableRefObject<AiAgentMessage[]>
  statusRef: MutableRefObject<AgentStatus>
}

function useCliAiAgentRuntime(fileCallbacks: AgentFileCallbacks | undefined): UseCliAiAgentRuntime {
  const [messages, setMessages] = useState<AiAgentMessage[]>([])
  const [status, setStatus] = useState<AgentStatus>('idle')
  const abortRef = useRef({ aborted: false })
  const responseAccRef = useRef('')
  const fileCallbacksRef = useRef(fileCallbacks)
  const toolInputMapRef = useRef<Map<string, ToolInvocation>>(new Map())
  const messagesRef = useRef<AiAgentMessage[]>([])
  const statusRef = useRef<AgentStatus>('idle')

  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { statusRef.current = status }, [status])
  useEffect(() => { fileCallbacksRef.current = fileCallbacks }, [fileCallbacks])

  return {
    messages,
    setMessages,
    status,
    setStatus,
    abortRef,
    responseAccRef,
    fileCallbacksRef,
    toolInputMapRef,
    messagesRef,
    statusRef,
  }
}

function useSharedCliAiAgentRuntime(
  sessionId: string | undefined,
  fileCallbacks: AgentFileCallbacks | undefined,
): UseCliAiAgentRuntime {
  const resolvedSessionId = sessionId ?? ''
  const subscribe = useCallback((listener: () => void) => (
    resolvedSessionId ? subscribeAiWorkspaceSession(resolvedSessionId, listener) : () => {}
  ), [resolvedSessionId])
  const getSnapshot = useCallback(() => aiWorkspaceSessionSnapshot(resolvedSessionId), [resolvedSessionId])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const dispatchers = resolvedSessionId
    ? aiWorkspaceSessionDispatchers(resolvedSessionId)
    : { setMessages: () => {}, setStatus: () => {} }
  const abortRef = useRef({ aborted: false })
  const responseAccRef = useRef('')
  const fileCallbacksRef = useRef(fileCallbacks)
  const toolInputMapRef = useRef<Map<string, ToolInvocation>>(new Map())
  const messagesRef = useRef<AiAgentMessage[]>(snapshot.messages)
  const statusRef = useRef<AgentStatus>(snapshot.status)

  useEffect(() => { messagesRef.current = snapshot.messages }, [snapshot.messages])
  useEffect(() => { statusRef.current = snapshot.status }, [snapshot.status])
  useEffect(() => { fileCallbacksRef.current = fileCallbacks }, [fileCallbacks])

  return {
    messages: snapshot.messages,
    setMessages: dispatchers.setMessages,
    status: snapshot.status,
    setStatus: dispatchers.setStatus,
    abortRef,
    responseAccRef,
    fileCallbacksRef,
    toolInputMapRef,
    messagesRef,
    statusRef,
  }
}

function selectedDocumentScope(documentRootPath: string, directoryRoots?: string[], explicitScope?: AiConversationDocumentScope): AiConversationDocumentScope {
  return explicitScope ?? { documentRootPath, allowedRoots: directoryRoots ?? [], writableRoots: directoryRoots ?? [] }
}

function documentScopedRuntime(runtime: AiAgentSessionRuntime, documentRootPath: string): AiAgentSessionRuntime {
  const root = normalizeFilePathSeparators(documentRootPath).replace(/\/+$/u, '')
  const callbacks = runtime.fileCallbacksRef
  return {
    ...runtime,
    fileCallbacksRef: { current: {
      onFileCreated: path => callbacks.current?.onFileCreated?.(`${root}/${path}`),
      onFileModified: path => callbacks.current?.onFileModified?.(`${root}/${path}`),
      onDocumentFilesChanged: () => callbacks.current?.onDocumentFilesChanged?.(),
    } },
  }
}

export function useCliAiAgent(
  documentRootPath: string,
  documentRootPaths: string[] | undefined,
  contextPrompt: string | undefined,
  fileCallbacks: AgentFileCallbacks | undefined,
  options: UseCliAiAgentOptions,
) {
  const { agent, agentReady, model, sessionId, target } = options
  const localConversationId = useRef(createScopedStreamEventName('ai-conversation'))
  const pendingRequestEpoch = useRef(0)
  const locale = options.locale ?? 'en'
  const { permissionMode } = options
  const localRuntime = useCliAiAgentRuntime(fileCallbacks)
  const sharedRuntime = useSharedCliAiAgentRuntime(sessionId, fileCallbacks)
  const runtime = sessionId ? sharedRuntime : localRuntime
  const { messages, status } = runtime
  const documentScopeRef = useRef<{ sessionId: string | undefined; scope: AiConversationDocumentScope } | null>(null)

  function captureDocumentScope(): AiConversationDocumentScope | undefined {
    if (documentScopeRef.current && documentScopeRef.current.sessionId === sessionId) return documentScopeRef.current.scope
    const storedScope = sessionId ? aiWorkspaceSessionSnapshot(sessionId).documentScope : undefined
    const candidate = selectedDocumentScope(documentRootPath, documentRootPaths, options.documentScope)
    if (!candidate.documentRootPath && !storedScope) return undefined
    const scope = sessionId
      ? captureAiWorkspaceSessionDocumentScope(sessionId, candidate)
      : copyAiConversationDocumentScope(candidate)
    documentScopeRef.current = { sessionId, scope }
    return scope
  }

  async function buildAgentContext(captureScope: boolean) {
    const conversationId = sessionId || localConversationId.current
    const documentScope = captureScope && agentReady && target?.kind !== 'api_model'
      ? captureDocumentScope()
      : undefined
    const executionScope = documentScope ?? selectedDocumentScope(documentRootPath)
    const agentDocsPath = await getAgentDocsPath()

    return {
      conversationId,
      agent,
      model,
      agentDocsPath,
      locale,
      target,
      ready: agentReady,
      documentRootPath: executionScope.documentRootPath,
      allowedRoots: executionScope.allowedRoots,
      writableRoots: executionScope.writableRoots,
      permissionMode,
      systemPromptOverride: contextPrompt,
    }
  }

  async function sendPrompt(text: string, references?: DocumentReference[]): Promise<void> {
    const epoch = pendingRequestEpoch.current
    const context = await buildAgentContext(Boolean(text.trim()))
    if (epoch !== pendingRequestEpoch.current) return
    await sendAgentMessage({
      runtime: documentScopedRuntime(runtime, context.documentRootPath),
      context,
      prompt: { text, references },
    })
  }

  async function sendMessage(text: string, references?: DocumentReference[]): Promise<void> {
    await sendPrompt(text, references)
  }

  async function regenerateMessage(messageId: string): Promise<void> {
    const epoch = pendingRequestEpoch.current
    const context = await buildAgentContext(true)
    if (epoch !== pendingRequestEpoch.current) return
    await regenerateAgentMessage({
      runtime: documentScopedRuntime(runtime, context.documentRootPath),
      context,
      messageId,
    })
  }

  function stopMessage(): void {
    stopAgentMessage(runtime, { agent, locale })
  }

  function clearConversation(): void {
    pendingRequestEpoch.current += 1
    if (!sessionId) localConversationId.current = createScopedStreamEventName('ai-conversation')
    clearAgentConversation(runtime)
    documentScopeRef.current = null
    if (sessionId) resetAiWorkspaceSession(sessionId)
  }

  function addLocalMarker(text: string): void {
    addAgentLocalMarker(runtime, text)
  }

  return { messages, status, sendMessage, stopMessage, regenerateMessage, clearConversation, addLocalMarker }
}
