import { AI_AGENT_DEFINITIONS, isAiAgentInstalled, type AiAgentId, type AiAgentsStatus } from '../../lib/aiAgents'
import {
  isAiGuidanceStatusChecking,
  aiGuidanceNeedsRestore,
  type AiGuidanceStatus,
} from '../../lib/aiGuidance'
import type { CommandAction } from './types'

const AI_AGENT_KEYWORDS = Array.from(
  new Set(
  AI_AGENT_DEFINITIONS.flatMap((definition) => [
    definition.id,
    definition.shortLabel.toLowerCase(),
    definition.label.toLowerCase(),
  ]),
  ),
)

function aiAgentKeywords(...keywords: string[]): string[] {
  return [...keywords, ...AI_AGENT_KEYWORDS]
}

interface AiAgentCommandsConfig {
  aiFeaturesEnabled?: boolean
  aiAgentsStatus?: AiAgentsStatus
  aiGuidanceStatus?: AiGuidanceStatus
  selectedAiAgent?: AiAgentId
  selectedAiAgentLabel?: string
  onOpenAiAgents?: () => void
  onRestoreAiGuidance?: () => void
  onCycleDefaultAiAgent?: () => void
  onSetDefaultAiAgent?: (agent: AiAgentId) => void
}

function explicitSwitchCommands({
  aiAgentsStatus,
  selectedAiAgent,
  onSetDefaultAiAgent,
}: Pick<AiAgentCommandsConfig, 'aiAgentsStatus' | 'selectedAiAgent' | 'onSetDefaultAiAgent'>): CommandAction[] {
  if (!aiAgentsStatus || !selectedAiAgent || !onSetDefaultAiAgent) return []

  return AI_AGENT_DEFINITIONS.filter((definition) => definition.id !== selectedAiAgent)
    .filter((definition) => isAiAgentInstalled(aiAgentsStatus, definition.id))
    .map((definition) => ({
      id: `switch-ai-agent-${definition.id}`,
      label: `Switch AI Agent to ${definition.label}`,
      group: 'Settings' as const,
      keywords: aiAgentKeywords('ai', 'agent', 'default', 'switch'),
      enabled: true,
      execute: () => onSetDefaultAiAgent(definition.id),
    }))
}

function restoreGuidanceCommands({
  aiGuidanceStatus,
  onRestoreAiGuidance,
}: Pick<AiAgentCommandsConfig, 'aiGuidanceStatus' | 'onRestoreAiGuidance'>): CommandAction[] {
  if (!aiGuidanceStatus || !onRestoreAiGuidance) return []
  if (isAiGuidanceStatusChecking(aiGuidanceStatus)) return []
  if (!aiGuidanceNeedsRestore(aiGuidanceStatus)) return []

  return [
    {
      id: 'restore-ai-guidance',
      label: 'Restore Ink AI Guidance',
      group: 'Settings',
      keywords: aiAgentKeywords('ai', 'agent', 'guidance', 'restore', 'repair', 'agents', 'antigravity', 'gemini'),
      enabled: true,
      execute: () => onRestoreAiGuidance(),
    },
  ]
}

export function buildAiAgentCommands(options: AiAgentCommandsConfig): CommandAction[] {
  const {
    aiFeaturesEnabled = true,
    aiAgentsStatus,
    aiGuidanceStatus,
    selectedAiAgent,
    selectedAiAgentLabel,
    onOpenAiAgents,
    onRestoreAiGuidance,
    onCycleDefaultAiAgent,
    onSetDefaultAiAgent,
  } = options
  if (!aiFeaturesEnabled) return []

  const commands: CommandAction[] = [
    {
      id: 'open-ai-agents',
      label: 'Open AI Agents',
      group: 'Settings',
      keywords: aiAgentKeywords('ai', 'agent', 'agents', 'assistant', 'settings'),
      enabled: !!onOpenAiAgents,
      execute: () => onOpenAiAgents?.(),
    },
  ]

  commands.push(
    ...restoreGuidanceCommands({
    aiGuidanceStatus,
    onRestoreAiGuidance,
    }),
  )

  const switchCommands = explicitSwitchCommands({
    aiAgentsStatus,
    selectedAiAgent,
    onSetDefaultAiAgent,
  })
  if (aiAgentsStatus && selectedAiAgent) {
    return [...commands, ...switchCommands]
  }

  commands.push({
    id: 'switch-default-ai-agent',
    label: selectedAiAgentLabel ? `Switch Default AI Agent (${selectedAiAgentLabel})` : 'Switch Default AI Agent',
    group: 'Settings',
    keywords: aiAgentKeywords('ai', 'agent', 'default', 'switch'),
    enabled: !!onCycleDefaultAiAgent,
    execute: () => onCycleDefaultAiAgent?.(),
  })

  return commands
}
