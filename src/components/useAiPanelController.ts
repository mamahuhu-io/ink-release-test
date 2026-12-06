import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import type { AiAgentId, AiAgentReadiness } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import type { AppLocale } from '../lib/i18n'
import { trackAiAgentPermissionModeChanged } from '../lib/productAnalytics'
import {
  aiAgentPermissionModeMarker,
  normalizeAiAgentPermissionMode,
  type AiAgentPermissionMode,
} from '../lib/aiAgentPermissionMode'
import { useCliAiAgent, type AgentFileCallbacks } from '../hooks/useCliAiAgent'
import type { AiConversationDocumentScope } from '../lib/aiWorkspaceSessionStore'
import type { FileEntry } from '../types'
import { getDocumentRootPreferences, subscribeDocumentRootPreferences, updateDocumentRootPreferencesField } from '../utils/documentRootPreferencesStore'
import type { DocumentListItem, DocumentReference } from '../utils/ai-context'
import { useAiPanelContextSnapshot } from './useAiPanelContextSnapshot'

interface UseAiPanelControllerArgs {
  documentRootPath: string
  documentRootPaths?: string[]
  documentScope?: AiConversationDocumentScope
  defaultAiAgent: AiAgentId
  defaultAiTarget?: AiTarget
  defaultAiAgentReady: boolean
  defaultAiAgentReadiness?: AiAgentReadiness
  activeEntry?: FileEntry | null
  activeDocumentContent?: string | null
  entries?: FileEntry[]
  openTabs?: FileEntry[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
  locale?: AppLocale
  model?: string
  onOpenDocument?: (path: string) => void
  onFileCreated?: (relativePath: string) => void
  onFileModified?: (relativePath: string) => void
  onDocumentFilesChanged?: () => void
  sessionId?: string
}

export interface AiPanelController {
  agent: ReturnType<typeof useCliAiAgent>
  input: string
  setInput: React.Dispatch<React.SetStateAction<string>>
  linkedEntries: ReturnType<typeof useAiPanelContextSnapshot>['linkedEntries']
  hasContext: boolean
  isActive: boolean
  permissionMode: AiAgentPermissionMode
  handleSend: (text: string, references: DocumentReference[]) => void
  handleStop: () => void
  handleNavigateWikilink: (target: string) => void
  handlePermissionModeChange: (mode: AiAgentPermissionMode) => void
  handleNewChat: () => void
}

function resolveAgentReady(readiness: AiAgentReadiness | undefined, ready: boolean): boolean {
  return (readiness ?? (ready ? 'ready' : 'missing')) === 'ready'
}

function useAiAgentPermissionMode(): AiAgentPermissionMode {
  const documentRootPreferences = useSyncExternalStore(subscribeDocumentRootPreferences, getDocumentRootPreferences)
  return normalizeAiAgentPermissionMode(documentRootPreferences.ai_agent_permission_mode)
}

function useAgentFileCallbacks({
  onFileCreated,
  onFileModified,
  onDocumentFilesChanged,
}: Pick<UseAiPanelControllerArgs, 'onFileCreated' | 'onFileModified' | 'onDocumentFilesChanged'>): AgentFileCallbacks {
  return useMemo<AgentFileCallbacks>(
    () => ({
    onFileCreated,
    onFileModified,
    onDocumentFilesChanged,
    }),
    [onFileCreated, onFileModified, onDocumentFilesChanged],
  )
}

function useAiPermissionModeHandler({
  agent,
  defaultAiAgent,
  isActive,
  locale,
  permissionMode,
}: {
  agent: ReturnType<typeof useCliAiAgent>
  defaultAiAgent: AiAgentId
  isActive: boolean
  locale: AppLocale
  permissionMode: AiAgentPermissionMode
}) {
  return useCallback(
    (mode: AiAgentPermissionMode) => {
    const nextMode = normalizeAiAgentPermissionMode(mode)
    if (isActive || nextMode === permissionMode) return

    updateDocumentRootPreferencesField('ai_agent_permission_mode', nextMode)
    trackAiAgentPermissionModeChanged(defaultAiAgent, nextMode)
    agent.addLocalMarker(aiAgentPermissionModeMarker(nextMode, locale))
    },
    [agent, defaultAiAgent, isActive, locale, permissionMode],
  )
}

function usePanelAgent(
  options: Pick<
  UseAiPanelControllerArgs,
  | 'documentRootPath'
  | 'documentRootPaths'
  | 'documentScope'
  | 'defaultAiAgent'
  | 'defaultAiTarget'
  | 'defaultAiAgentReady'
  | 'defaultAiAgentReadiness'
  | 'locale'
  | 'model'
  | 'onFileCreated'
  | 'onFileModified'
  | 'onDocumentFilesChanged'
  | 'sessionId'
  > & { contextPrompt?: string },
) {
  const { documentRootPath, documentRootPaths, documentScope, contextPrompt, defaultAiAgent, defaultAiTarget, defaultAiAgentReady, defaultAiAgentReadiness, locale, model, onFileCreated, onFileModified, onDocumentFilesChanged, sessionId } = options
  const fileCallbacks = useAgentFileCallbacks({
    onFileCreated,
    onFileModified,
    onDocumentFilesChanged,
  })
  const permissionMode = useAiAgentPermissionMode()
  const agent = useCliAiAgent(documentRootPath, documentRootPaths, contextPrompt, fileCallbacks, {
    agent: defaultAiAgent,
    model,
    target: defaultAiTarget,
    locale,
    agentReady: resolveAgentReady(defaultAiAgentReadiness, defaultAiAgentReady),
    permissionMode,
    sessionId,
    documentScope,
  })
  return { agent, permissionMode }
}

function useAiPanelActions({
  agent,
  isActive,
  onOpenDocument,
  setInput,
}: {
  agent: ReturnType<typeof usePanelAgent>['agent']
  isActive: boolean
  onOpenDocument: UseAiPanelControllerArgs['onOpenDocument']
  setInput: (value: string) => void
}) {
  const handleSend = useCallback(
    (text: string, references: DocumentReference[]) => {
      if (!text.trim() || isActive) return
      agent.sendMessage(text, references)
      setInput('')
    },
    [agent, isActive, setInput],
  )
  const handleStop = useCallback(() => {
    if (isActive) agent.stopMessage()
  }, [agent, isActive])
  const handleNavigateWikilink = useCallback((target: string) => onOpenDocument?.(target), [onOpenDocument])
  const handleNewChat = useCallback(() => {
    agent.clearConversation()
    setInput('')
  }, [agent, setInput])
  return { handleSend, handleStop, handleNavigateWikilink, handleNewChat }
}

export function useAiPanelController(options: UseAiPanelControllerArgs): AiPanelController {
  const { documentRootPath, documentRootPaths, defaultAiAgent, defaultAiTarget, defaultAiAgentReady, defaultAiAgentReadiness, activeEntry, activeDocumentContent, entries, openTabs, documentList, documentListFilter, locale = 'en', model, onOpenDocument, onFileCreated, onFileModified, onDocumentFilesChanged, sessionId } = options
  const [input, setInput] = useState('')
  const { linkedEntries, contextPrompt } = useAiPanelContextSnapshot({ activeEntry, activeDocumentContent, entries, input, openTabs, documentList, documentListFilter })

  const { agent, permissionMode } = usePanelAgent({
    documentRootPath,
    documentRootPaths,
    documentScope: options.documentScope,
    contextPrompt,
    defaultAiAgent,
    defaultAiTarget,
    defaultAiAgentReady,
    defaultAiAgentReadiness,
    locale,
    model,
    onFileCreated,
    onFileModified,
    onDocumentFilesChanged,
    sessionId,
  })
  const isActive = agent.status === 'thinking' || agent.status === 'tool-executing'
  const { handleSend, handleStop, handleNavigateWikilink, handleNewChat } = useAiPanelActions({
    agent,
    isActive,
    onOpenDocument,
    setInput,
  })

  const handlePermissionModeChange = useAiPermissionModeHandler({
    agent,
    defaultAiAgent,
    isActive,
    locale,
    permissionMode,
  })

  return {
    agent,
    input,
    setInput,
    linkedEntries,
    hasContext: !!activeEntry,
    isActive,
    permissionMode,
    handleSend,
    handleStop,
    handleNavigateWikilink,
    handlePermissionModeChange,
    handleNewChat,
  }
}
