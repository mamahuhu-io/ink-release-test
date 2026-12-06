import { useCallback, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { AiPanelComposer, AiPanelHeader, AiPanelMessageHistory } from './AiPanelChrome'
import { DEFAULT_AI_AGENT, getAiAgentDefinition, type AiAgentId, type AiAgentReadiness } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import type { AppLocale } from '../lib/i18n'
import type { DocumentListItem } from '../utils/ai-context'
import type { FileEntry } from '../types'
import { useAiPanelController, type AiPanelController } from './useAiPanelController'
import { useAiPanelPromptQueue } from './useAiPanelPromptQueue'
import { useAiPanelFocus } from './useAiPanelFocus'
import { resumeEditorFocus, useInspectorFocusBoundary } from '../hooks/editorFocusOwnership'

export type { AiAgentMessage } from '../hooks/useCliAiAgent'

interface AiPanelProps {
  onClose: () => void
  onOpenDocument?: (path: string) => void
  onUnsupportedAiPaste?: (message: string) => void
  defaultAiAgent?: AiAgentId
  defaultAiTarget?: AiTarget
  defaultAiAgentReadiness?: AiAgentReadiness
  defaultAiAgentReady?: boolean
  locale?: AppLocale
  onFileCreated?: (relativePath: string) => void
  onFileModified?: (relativePath: string) => void
  onDocumentFilesChanged?: () => void
  documentRootPath: string
  documentRootPaths?: string[]
  activeEntry?: FileEntry | null
  /** Direct content of the active note from the editor tab. */
  activeDocumentContent?: string | null
  entries?: FileEntry[]
  openTabs?: FileEntry[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
}

interface AiPanelViewProps {
  controller: AiPanelController
  onClose: () => void
  onOpenDocument?: (path: string) => void
  onUnsupportedAiPaste?: (message: string) => void
  defaultAiAgent?: AiAgentId
  defaultAiTarget?: AiTarget
  defaultAiAgentReadiness?: AiAgentReadiness
  defaultAiAgentReady?: boolean
  locale?: AppLocale
  activeEntry?: FileEntry | null
  entries?: FileEntry[]
  interactive?: boolean
  showHeader?: boolean
  showLeftBorder?: boolean
  surface?: 'default' | 'sidebar'
  composerControls?: ReactNode
  onForkMessage?: (messageId: string) => void
  onQueuedPromptTarget?: (targetId: string) => void
  onSendPrompt?: (text: string) => void
  onMessageHistoryScrollStateChange?: (scrolled: boolean) => void
  targetId?: string
}

function readinessFromReadyFlag(ready: boolean | undefined): AiAgentReadiness {
  return (ready ?? true) ? 'ready' : 'missing'
}

function resolveDefaultAgent(agent: AiAgentId | undefined): AiAgentId {
  return agent ?? DEFAULT_AI_AGENT
}

function resolveDefaultReadiness(
  readiness: AiAgentReadiness | undefined,
  ready: boolean | undefined,
): AiAgentReadiness {
  return readiness ?? readinessFromReadyFlag(ready)
}

function resolveDefaultTarget(target: AiTarget | undefined, agent: AiAgentId) {
  if (target) return { label: target.label, kind: target.kind }
  return { label: getAiAgentDefinition(agent).label, kind: 'agent' as const }
}

interface AiPanelViewModel {
  agentLabel: string
  defaultAiAgent: AiAgentId
  defaultAiAgentReadiness: AiAgentReadiness
  targetKind: AiTarget['kind']
}

function resolveAiPanelViewModel({
  defaultAiAgent,
  defaultAiAgentReadiness,
  defaultAiAgentReady,
  defaultAiTarget,
}: {
  defaultAiAgent?: AiAgentId
  defaultAiAgentReadiness?: AiAgentReadiness
  defaultAiAgentReady?: boolean
  defaultAiTarget?: AiTarget
}): AiPanelViewModel {
  const resolvedAgent = resolveDefaultAgent(defaultAiAgent)
  const resolvedReadiness = resolveDefaultReadiness(defaultAiAgentReadiness, defaultAiAgentReady)
  const resolvedTarget = resolveDefaultTarget(defaultAiTarget, resolvedAgent)

  return {
    agentLabel: resolvedTarget.label,
    defaultAiAgent: resolvedAgent,
    defaultAiAgentReadiness: resolvedReadiness,
    targetKind: resolvedTarget.kind,
  }
}

function aiPanelFrameStyle(isActive: boolean, showLeftBorder: boolean): CSSProperties {
  return {
    outline: 'none',
    borderLeft: showLeftBorder ? (isActive ? '2px solid var(--accent-blue)' : '1px solid var(--border)') : undefined,
    animation: showLeftBorder && isActive ? 'ai-border-pulse 2s ease-in-out infinite' : undefined,
    transition: showLeftBorder ? 'border-color 0.3s ease' : undefined,
  }
}

function useReleaseEditorFocusOnUnmount(panelRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => () => {
    const panel = panelRef.current
    if (panel?.contains(document.activeElement)) resumeEditorFocus()
  }, [panelRef])
}

interface AiPanelFrameProps {
  children: ReactNode
  isActive: boolean
  panelRef: RefObject<HTMLElement | null>
  showLeftBorder: boolean
  surface: 'default' | 'sidebar'
}

function AiPanelFrame({ children, isActive, panelRef, showLeftBorder, surface }: AiPanelFrameProps) {
  useInspectorFocusBoundary(panelRef)
  useReleaseEditorFocusOnUnmount(panelRef)

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      className={`flex flex-1 flex-col overflow-hidden ${surface === 'sidebar' ? 'bg-sidebar text-sidebar-foreground' : 'bg-background text-foreground'}`}
      style={aiPanelFrameStyle(isActive, showLeftBorder)}
      data-testid="ai-panel"
      data-ai-active={isActive || undefined}
    >
      {children}
    </aside>
  )
}

interface AiPanelInteraction {
  inputRef: RefObject<HTMLDivElement | null>
  panelRef: RefObject<HTMLElement | null>
  send: AiPanelController['handleSend']
}

function useAiPanelInteraction(options: AiPanelViewProps): AiPanelInteraction {
  const { controller, interactive = true, onClose, onQueuedPromptTarget, onSendPrompt, targetId } = options
  const { agent, input, isActive, setInput, handleSend } = controller
  const inputRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  useAiPanelPromptQueue({
    agent, currentTargetId: targetId, input, isActive,
    onTargetChange: onQueuedPromptTarget, setInput, enabled: interactive,
  })
  useAiPanelFocus({
    inputRef, panelRef, hasMessages: agent.messages.length > 0,
    isActive, onClose, enabled: interactive,
  })
  const send = useCallback<AiPanelController['handleSend']>((text, references) => {
    if (!text.trim() || isActive) return
    onSendPrompt?.(text)
    handleSend(text, references)
  }, [handleSend, isActive, onSendPrompt])
  return { inputRef, panelRef, send }
}

interface AiPanelConversationProps {
  options: AiPanelViewProps
  view: AiPanelViewModel
  interaction: AiPanelInteraction
}

function AiPanelConversation({ options, view, interaction }: AiPanelConversationProps) {
  const { controller, locale = 'en' } = options
  const { agent, hasContext, input, isActive, setInput, handleNavigateWikilink, handleStop } = controller
  return <>
    <AiPanelMessageHistory
      agentLabel={view.agentLabel}
      agentReadiness={view.defaultAiAgentReadiness}
      locale={locale}
      messages={agent.messages}
      isActive={isActive}
      onForkMessage={options.onForkMessage}
      onOpenDocument={options.onOpenDocument}
      onNavigateWikilink={handleNavigateWikilink}
      onRegenerateMessage={agent.regenerateMessage}
      onScrollStateChange={options.onMessageHistoryScrollStateChange}
      hasContext={hasContext}
    />
    <AiPanelComposer
      entries={options.entries ?? []}
      agentLabel={view.agentLabel}
      agentReadiness={view.defaultAiAgentReadiness}
      locale={locale}
      input={input}
      inputRef={interaction.inputRef}
      isActive={isActive}
      controls={options.composerControls}
      onChange={setInput}
      onSend={interaction.send}
      onStop={handleStop}
      onUnsupportedAiPaste={options.onUnsupportedAiPaste}
    />
  </>
}

export function AiPanelView(options: AiPanelViewProps) {
  const { controller, onClose, locale = 'en', showHeader = true, showLeftBorder = true, surface = 'default' } = options
  const { isActive, permissionMode, handlePermissionModeChange, handleNewChat } = controller
  const view = resolveAiPanelViewModel(options)
  const interaction = useAiPanelInteraction(options)
  return (
    <AiPanelFrame panelRef={interaction.panelRef} isActive={isActive} showLeftBorder={showLeftBorder} surface={surface}>
      {showHeader && <AiPanelHeader
        agentLabel={view.agentLabel}
        agentReadiness={view.defaultAiAgentReadiness}
        targetKind={view.targetKind}
        locale={locale}
        permissionMode={permissionMode}
        permissionModeDisabled={isActive}
        onPermissionModeChange={handlePermissionModeChange}
        onClose={onClose}
        onNewChat={handleNewChat}
      />}
      <AiPanelConversation options={options} view={view} interaction={interaction} />
    </AiPanelFrame>
  )
}

export function AiPanel(options: AiPanelProps) {
  const view = resolveAiPanelViewModel(options)
  const controller = useAiPanelController({
    ...options,
    defaultAiAgent: view.defaultAiAgent,
    defaultAiAgentReady: options.defaultAiAgentReady ?? true,
    defaultAiAgentReadiness: view.defaultAiAgentReadiness,
    locale: options.locale ?? 'en',
  })
  return <AiPanelView {...options} controller={controller}
    defaultAiAgentReadiness={view.defaultAiAgentReadiness} targetId={options.defaultAiTarget?.id} />
}
