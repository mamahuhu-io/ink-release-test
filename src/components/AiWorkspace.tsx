import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { DEFAULT_AI_AGENT, type AiAgentId } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import { translate, type AppLocale } from '../lib/i18n'
import { trackAiWorkspaceChatTitled, trackAiWorkspaceSidebarToggled } from '../lib/productAnalytics'
import { preferredAgentModel, type AiAgentModelCatalog } from '../lib/aiAgentModels'
import { useAiAgentModelCatalog } from '../hooks/useAiAgentModelCatalog'
import type { AgentStatus } from '../hooks/useCliAiAgent'
import type { FileEntry } from '../types'
import { NEW_AI_CHAT_EVENT } from '../utils/aiPromptBridge'
import type { GenerateAiConversationTitleRequest } from '../utils/aiConversationTitle'
import { cloneAiWorkspaceSessionUntilMessage } from '../lib/aiWorkspaceSessionStore'
import { WorkspaceResizeHandles } from './AiWorkspaceResizeHandles'
import { ConversationSidebar } from './AiWorkspaceSidebar'
import { ResizeHandle } from './ResizeHandle'
import { SideWorkspaceHeader } from './AiWorkspaceSideHeader'
import { buildAiWorkspaceTargetGroups, type AiWorkspaceTargetGroups } from './aiWorkspaceTargetGroups'
import { activeConversationForState, canArchiveConversation, firstTarget, flatTargets, resolveTarget, useConversations, type AiConversation } from './aiWorkspaceConversations'
import { useAiWorkspaceSizing, workspaceClassName, workspaceStyle, type AiWorkspaceMode, type AiWorkspaceSizing } from './aiWorkspaceSizing'
import { ConversationSession } from './ai-workspace/ConversationSession'
import type { AiWorkspaceProps } from './ai-workspace/workspaceConversationModel'
export type { AiConversation } from './aiWorkspaceConversations'

type ResolvedAiWorkspaceProps = AiWorkspaceProps & {
  defaultAiAgent: AiAgentId
  defaultAiAgentReady: boolean
  entries: FileEntry[]
  locale: AppLocale
  mode: AiWorkspaceMode
}

interface AiWorkspaceModel {
  activeConversation: AiConversation | undefined
  activeId: string
  addDefaultConversation: () => void
  archiveConversationSafely: (id: string) => void
  canArchiveConversation: (conversation: AiConversation) => boolean
  closeConversationSafely: (id: string) => void
  conversations: AiConversation[]
  fallbackTarget: AiTarget
  forkConversationUntilMessage: (sourceId: string, messageId: string) => void
  groups: AiWorkspaceTargetGroups
  modelCatalog: AiAgentModelCatalog
  modelCatalogReady: boolean
  handleStatusChange: (id: string, status: AgentStatus) => void
  renameConversation: (id: string, title: string) => void
  reorderConversation: (activeId: string, overId: string) => void
  restoreConversation: (id: string) => void
  sidebarCollapsed: boolean
  setActiveId: (id: string) => void
  setConversationTarget: (id: string, targetId: string) => void
  setConversationModel: (id: string, modelId: string | null) => void
  setShowArchived: (show: boolean) => void
  showArchived: boolean
  statuses: Record<string, AgentStatus>
  markConversationActivity: (id: string) => void
  titleConversationFromAnswer: (request: GenerateAiConversationTitleRequest & { id: string }) => void
  toggleSidebarCollapsed: () => void
  updateDefaultConversationTargets: (targetId: string) => void
}

function resolveAiAgentDefaults(props: AiWorkspaceProps) {
  return {
    defaultAiAgent: props.defaultAiAgent ?? DEFAULT_AI_AGENT,
    defaultAiAgentReady: props.defaultAiAgentReady ?? true,
  }
}

function resolveAiWorkspaceProps(props: AiWorkspaceProps): ResolvedAiWorkspaceProps {
  return {
    ...props,
    ...resolveAiAgentDefaults(props),
    entries: props.entries ?? [],
    locale: props.locale ?? 'en',
    mode: props.mode ?? 'docked',
  }
}

function SideAiWorkspaceLayout({
  model,
  sizing,
  workspace,
}: {
  model: AiWorkspaceModel
  sizing: AiWorkspaceSizing
  workspace: ResolvedAiWorkspaceProps
}) {
  const [expanded, setExpanded] = useState(false)
  const [headerSeparated, setHeaderSeparated] = useState(false)

  return (
    <aside
      className={workspaceClassName('side', expanded)}
      style={workspaceStyle('side', sizing.workspaceSize, expanded)}
      data-testid="ai-workspace"
      data-ai-workspace-mode="side"
      data-ai-workspace-expanded={expanded ? 'true' : 'false'}
      aria-label={translate(workspace.locale, 'ai.workspace.title')}
    >
      {!expanded && <WorkspaceResizeHandles mode="side" onResize={sizing.onWorkspaceResize} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <SideWorkspaceHeader
          activeId={model.activeId}
          conversations={model.conversations}
          expanded={expanded}
          locale={workspace.locale}
          onClose={workspace.onClose}
          onCloseConversation={model.closeConversationSafely}
          onNewChat={model.addDefaultConversation}
          onRename={model.renameConversation}
          onReorder={model.reorderConversation}
          onSelect={model.setActiveId}
          onToggleExpanded={() => setExpanded((current) => !current)}
          separated={headerSeparated}
          statuses={model.statuses}
        />
        <ConversationSessions
          model={model}
          workspace={workspace}
          onMessageHistoryScrollStateChange={setHeaderSeparated}
        />
      </div>
    </aside>
  )
}

function useActiveConversationSync(
  activeConversation: AiConversation | undefined,
  activeId: string,
  setActiveId: (id: string) => void,
) {
  useEffect(() => {
    if (activeConversation && activeConversation.id !== activeId) setActiveId(activeConversation.id)
  }, [activeConversation, activeId, setActiveId])
}

function useArchiveConversationSafely({
  addConversation,
  archiveConversation,
  conversations,
  fallbackTarget,
}: {
  addConversation: (target: AiTarget) => void
  archiveConversation: (id: string) => void
  conversations: AiConversation[]
  fallbackTarget: AiTarget
}) {
  return useCallback(
    (id: string) => {
    const conversation = conversations.find((candidate) => candidate.id === id)
    if (!conversation || !canArchiveConversation(conversation)) return

    const activeCount = conversations.filter((conversation) => !conversation.archived).length
    archiveConversation(id)
    if (activeCount <= 1) addConversation(fallbackTarget)
    },
    [addConversation, archiveConversation, conversations, fallbackTarget],
  )
}

function useTrackedConversationActions({
  conversations,
  renameConversation,
  titleConversationFromAnswer,
}: {
  conversations: AiConversation[]
  renameConversation: (id: string, title: string) => void
  titleConversationFromAnswer: (request: GenerateAiConversationTitleRequest & { id: string }) => void
}) {
  const trackedRenameConversation = useCallback(
    (id: string, title: string) => {
    if (!title.trim()) return
    renameConversation(id, title)
    trackAiWorkspaceChatTitled('manual')
    },
    [renameConversation],
  )
  const trackedTitleConversationFromAnswer = useCallback(
    (request: GenerateAiConversationTitleRequest & { id: string }) => {
    const conversation = conversations.find((candidate) => candidate.id === request.id)
    titleConversationFromAnswer(request)
    if (conversation?.usesDefaultTitle) trackAiWorkspaceChatTitled('generated')
    },
    [conversations, titleConversationFromAnswer],
  )

  return { trackedRenameConversation, trackedTitleConversationFromAnswer }
}

function useAiWorkspaceNewChatEvent(open: boolean, addDefaultConversation: () => void) {
  useEffect(() => {
    if (!open) return
    const handleNewChat = () => addDefaultConversation()
    window.addEventListener(NEW_AI_CHAT_EVENT, handleNewChat)
    return () => window.removeEventListener(NEW_AI_CHAT_EVENT, handleNewChat)
  }, [addDefaultConversation, open])
}

function useActiveTargetChange({
  fallbackTarget,
  groups,
  onActiveTargetChange,
  open,
  conversation,
}: {
  fallbackTarget: AiTarget
  groups: AiWorkspaceTargetGroups
  onActiveTargetChange?: (target: AiTarget) => void
  open: boolean
  conversation: AiConversation | undefined
}) {
  const activeTarget = useMemo(
    () => (conversation ? resolveTarget(conversation, groups, fallbackTarget) : undefined),
    [conversation, fallbackTarget, groups],
  )
  const notifiedTargetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open || !activeTarget) {
      notifiedTargetIdRef.current = null
      return
    }
    if (notifiedTargetIdRef.current === activeTarget.id) return

    notifiedTargetIdRef.current = activeTarget.id
    onActiveTargetChange?.(activeTarget)
  }, [activeTarget, onActiveTargetChange, open])
}

function useAiWorkspaceConversationState(workspace: ResolvedAiWorkspaceProps) {
  const groups = useMemo(
    () => buildAiWorkspaceTargetGroups(workspace.aiAgentsStatus, workspace.aiModelProviders),
    [workspace.aiAgentsStatus, workspace.aiModelProviders],
  )
  const fallbackTarget = useMemo(
    () => firstTarget(groups, workspace.defaultAiTarget, workspace.defaultAiAgent),
    [groups, workspace.defaultAiAgent, workspace.defaultAiTarget],
  )
  const { catalog: modelCatalog, ready: modelCatalogReady } = useAiAgentModelCatalog(workspace.open)
  const fallbackModelId = fallbackTarget.kind === 'agent' ? preferredAgentModel(fallbackTarget.agent) : null
  const conversationState = useConversations({
    fallbackModelId,
    fallbackTarget,
    initialActiveConversationId: workspace.initialActiveConversationId,
    locale: workspace.locale,
    onSettingsChange: workspace.onConversationSettingsChange,
    settings: workspace.conversationSettings,
    settingsReady: workspace.conversationSettingsReady ?? true,
  })
  return { groups, fallbackTarget, fallbackModelId, modelCatalog, modelCatalogReady, conversationState }
}

type AiWorkspaceConversationState = ReturnType<typeof useAiWorkspaceConversationState>

interface AiWorkspaceConversationActionsOptions {
  state: AiWorkspaceConversationState
  activeConversation: AiConversation | undefined
  setStatuses: Dispatch<SetStateAction<Record<string, AgentStatus>>>
}

function useAiWorkspaceConversationActions({ state, activeConversation, setStatuses }: AiWorkspaceConversationActionsOptions) {
  const { groups, fallbackTarget, fallbackModelId, conversationState } = state
  const {
    activeId, addConversation, archiveConversation, conversations,
    forkConversation, setActiveId, setConversationModel, setConversationTarget,
  } = conversationState
  const addDefaultConversation = useCallback(() => {
    addConversation(fallbackTarget, fallbackModelId)
  }, [addConversation, fallbackModelId, fallbackTarget])
  const selectConversationTarget = useCallback(
    (id: string, targetId: string) => {
      const nextTarget = flatTargets(groups).find((target) => target.id === targetId)
      if (!nextTarget) return
      setConversationTarget(id, targetId)
      setConversationModel(id, nextTarget.kind === 'agent' ? preferredAgentModel(nextTarget.agent) : null)
    },
    [groups, setConversationModel, setConversationTarget],
  )
  const archiveConversationSafely = useArchiveConversationSafely({
    addConversation,
    archiveConversation,
    conversations,
    fallbackTarget,
  })
  useActiveConversationSync(activeConversation, activeId, setActiveId)
  const handleStatusChange = useCallback((id: string, status: AgentStatus) => {
    setStatuses((current) => (Reflect.get(current, id) === status ? current : { ...current, [id]: status }))
  }, [setStatuses])
  const forkConversationUntilMessage = useCallback(
    (sourceId: string, messageId: string) => {
      const targetId = forkConversation(sourceId)
      if (!targetId) return
      cloneAiWorkspaceSessionUntilMessage(sourceId, targetId, messageId)
    },
    [forkConversation],
  )
  return {
    addDefaultConversation,
    selectConversationTarget,
    archiveConversationSafely,
    handleStatusChange,
    forkConversationUntilMessage,
  }
}

interface AiWorkspacePresentationActionsOptions {
  workspace: ResolvedAiWorkspaceProps
  state: AiWorkspaceConversationState
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>
  addDefaultConversation: () => void
}

function useAiWorkspacePresentationActions({ workspace, state, setSidebarCollapsed, addDefaultConversation }: AiWorkspacePresentationActionsOptions) {
  const { fallbackTarget, conversationState } = state
  const { conversations, renameConversation, titleConversationFromAnswer, updateDefaultConversationTargets } = conversationState
  const { trackedRenameConversation, trackedTitleConversationFromAnswer } = useTrackedConversationActions({
    conversations,
    renameConversation,
    titleConversationFromAnswer,
  })
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((current) => {
      const next = !current
      trackAiWorkspaceSidebarToggled(next, workspace.mode)
      return next
    })
  }, [setSidebarCollapsed, workspace.mode])
  useAiWorkspaceNewChatEvent(workspace.open, addDefaultConversation)
  useEffect(() => {
    updateDefaultConversationTargets(fallbackTarget.id)
  }, [fallbackTarget.id, updateDefaultConversationTargets])
  return { trackedRenameConversation, trackedTitleConversationFromAnswer, toggleSidebarCollapsed }
}

function useAiWorkspaceModel(workspace: ResolvedAiWorkspaceProps): AiWorkspaceModel {
  const state = useAiWorkspaceConversationState(workspace)
  const [statuses, setStatuses] = useState<Record<string, AgentStatus>>({})
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)
  const conversations = state.conversationState
  const activeConversation = activeConversationForState(conversations.conversations, conversations.activeId, conversations.showArchived)
  const actions = useAiWorkspaceConversationActions({ state, activeConversation, setStatuses })
  const presentation = useAiWorkspacePresentationActions({
    workspace, state, setSidebarCollapsed, addDefaultConversation: actions.addDefaultConversation,
  })
  return {
    activeConversation,
    activeId: conversations.activeId,
    addDefaultConversation: actions.addDefaultConversation,
    archiveConversationSafely: actions.archiveConversationSafely,
    canArchiveConversation,
    closeConversationSafely: conversations.closeConversation,
    conversations: conversations.conversations,
    fallbackTarget: state.fallbackTarget,
    forkConversationUntilMessage: actions.forkConversationUntilMessage,
    groups: state.groups,
    modelCatalog: state.modelCatalog,
    modelCatalogReady: state.modelCatalogReady,
    handleStatusChange: actions.handleStatusChange,
    renameConversation: presentation.trackedRenameConversation,
    reorderConversation: conversations.reorderConversation,
    restoreConversation: conversations.restoreConversation,
    sidebarCollapsed,
    setActiveId: conversations.setActiveId,
    setConversationModel: conversations.setConversationModel,
    setConversationTarget: actions.selectConversationTarget,
    setShowArchived: conversations.setShowArchived,
    showArchived: conversations.showArchived,
    statuses,
    markConversationActivity: conversations.markConversationActivity,
    titleConversationFromAnswer: presentation.trackedTitleConversationFromAnswer,
    toggleSidebarCollapsed: presentation.toggleSidebarCollapsed,
    updateDefaultConversationTargets: conversations.updateDefaultConversationTargets,
  }
}

function AiWorkspaceLayout({ model, workspace }: { model: AiWorkspaceModel; workspace: ResolvedAiWorkspaceProps }) {
  const sizing = useAiWorkspaceSizing(workspace.mode)
  if (workspace.mode === 'side') {
    return <SideAiWorkspaceLayout model={model} sizing={sizing} workspace={workspace} />
  }

  return (
    <section
      className={workspaceClassName(workspace.mode)}
      style={workspaceStyle(workspace.mode, sizing.workspaceSize)}
      data-testid="ai-workspace"
      data-ai-workspace-mode={workspace.mode}
      role="dialog"
      aria-label={translate(workspace.locale, 'ai.workspace.title')}
    >
      <WorkspaceResizeHandles mode={workspace.mode} onResize={sizing.onWorkspaceResize} />
      <ConversationSidebar
        activeId={model.activeId}
        collapsed={model.sidebarCollapsed}
        conversations={model.conversations}
        locale={workspace.locale}
        onCanArchive={model.canArchiveConversation}
        onArchive={model.archiveConversationSafely}
        onNewChat={model.addDefaultConversation}
        onRename={model.renameConversation}
        onRestore={model.restoreConversation}
        onSelect={model.setActiveId}
        onToggleCollapsed={model.toggleSidebarCollapsed}
        setShowArchived={model.setShowArchived}
        showArchived={model.showArchived}
        sidebarWidth={sizing.sidebarWidth}
        statuses={model.statuses}
      />
      {!model.sidebarCollapsed && <ResizeHandle onResize={sizing.onSidebarResize} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <ConversationSessions model={model} workspace={workspace} />
      </div>
    </section>
  )
}

function ConversationSessions({
  model,
  onMessageHistoryScrollStateChange,
  workspace,
}: {
  model: AiWorkspaceModel
  onMessageHistoryScrollStateChange?: (scrolled: boolean) => void
  workspace: ResolvedAiWorkspaceProps
}) {
  return (
    <div className="flex min-h-0 flex-1">
      {model.conversations.map((conversation) => {
        const target = resolveTarget(conversation, model.groups, model.fallbackTarget)

        return (
          <ConversationSession
            key={conversation.id}
            active={conversation.id === model.activeConversation?.id}
            activeEntry={workspace.activeEntry}
            activeDocumentContent={workspace.activeDocumentContent}
            aiAgentsStatus={workspace.aiAgentsStatus}
            conversation={conversation}
            defaultAiAgentReady={workspace.defaultAiAgentReady}
            entries={workspace.entries}
            groups={model.groups}
            locale={workspace.locale}
            modelCatalog={model.modelCatalog}
            modelCatalogReady={model.modelCatalogReady}
            mode={workspace.mode}
            documentList={workspace.documentList}
            documentListFilter={workspace.documentListFilter}
            onArchive={() => model.archiveConversationSafely(conversation.id)}
            onClose={workspace.onClose}
            onDock={workspace.onDock}
            onFileCreated={workspace.onFileCreated}
            onFileModified={workspace.onFileModified}
            onForkMessage={(messageId) => model.forkConversationUntilMessage(conversation.id, messageId)}
            onMessageHistoryScrollStateChange={onMessageHistoryScrollStateChange}
            onOpenAiSettings={workspace.onOpenAiSettings}
            onOpenDocument={workspace.onOpenDocument}
            onPopOut={workspace.onPopOut}
            onRestoreAiGuidance={workspace.onRestoreAiGuidance}
            onSelectModel={(modelId) => model.setConversationModel(conversation.id, modelId)}
            onSelectTarget={(targetId) => model.setConversationTarget(conversation.id, targetId)}
            onStatusChange={model.handleStatusChange}
            onPromptSubmitted={model.markConversationActivity}
            onTitleFromAnswer={model.titleConversationFromAnswer}
            onUnsupportedAiPaste={workspace.onUnsupportedAiPaste}
            onDocumentFilesChanged={workspace.onDocumentFilesChanged}
            openTabs={workspace.openTabs}
            readyFallbackTargetId={model.fallbackTarget.id}
            target={target}
            aiGuidanceStatus={workspace.aiGuidanceStatus}
            documentRootPath={workspace.documentRootPath}
            documentRootPaths={workspace.documentRootPaths}
          />
        )
      })}
    </div>
  )
}

export function AiWorkspace(props: AiWorkspaceProps) {
  const workspace = resolveAiWorkspaceProps(props)
  const model = useAiWorkspaceModel(workspace)
  const { onActiveConversationChange } = workspace

  useEffect(() => {
    if (!workspace.open || !model.activeId) return
    onActiveConversationChange?.(model.activeId)
  }, [model.activeId, onActiveConversationChange, workspace.open])
  useActiveTargetChange({
    fallbackTarget: model.fallbackTarget,
    groups: model.groups,
    onActiveTargetChange: workspace.onActiveTargetChange,
    open: workspace.open,
    conversation: model.activeConversation,
  })

  if (!workspace.open || !model.activeConversation) return null

  return <AiWorkspaceLayout model={model} workspace={workspace} />
}
