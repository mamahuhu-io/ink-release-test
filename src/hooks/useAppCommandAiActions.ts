import { useMemo } from 'react'
import type { AiAgentId, AiAgentsStatus } from '../lib/aiAgents'
import type { AiGuidanceStatus } from '../lib/aiGuidance'

interface AppCommandDialogs {
  toggleAIChat: () => void
  openSettings: () => void
}

interface AppCommandAiPreferences {
  defaultAiAgent: AiAgentId
  setDefaultAiAgent: (agent: AiAgentId) => void
  cycleDefaultAiAgent: () => void
  defaultAiAgentLabel: string
}

interface AppCommandAiActions {
  aiFeaturesEnabled: boolean
  onToggleAIChat?: () => void
  onOpenAiAgents?: () => void
  aiAgentsStatus?: AiAgentsStatus
  aiGuidanceStatus?: AiGuidanceStatus
  onRestoreAiGuidance?: () => void
  selectedAiAgent?: AiAgentId
  onSetDefaultAiAgent?: (agent: AiAgentId) => void
  onCycleDefaultAiAgent?: () => void
  selectedAiAgentLabel?: string
}

export function useAppCommandAiActions(
  aiFeaturesEnabled: boolean,
  dialogs: AppCommandDialogs,
  aiAgentsStatus: AiAgentsStatus,
  aiGuidanceStatus: AiGuidanceStatus,
  restoreAiGuidanceCommand: (() => void) | undefined,
  aiAgentPreferences: AppCommandAiPreferences,
): AppCommandAiActions {
  return useMemo(() => {
    if (!aiFeaturesEnabled) return { aiFeaturesEnabled: false }

    return {
      aiFeaturesEnabled: true,
      onToggleAIChat: dialogs.toggleAIChat,
      onOpenAiAgents: dialogs.openSettings,
      aiAgentsStatus,
      aiGuidanceStatus,
      onRestoreAiGuidance: restoreAiGuidanceCommand,
      selectedAiAgent: aiAgentPreferences.defaultAiAgent,
      onSetDefaultAiAgent: aiAgentPreferences.setDefaultAiAgent,
      onCycleDefaultAiAgent: aiAgentPreferences.cycleDefaultAiAgent,
      selectedAiAgentLabel: aiAgentPreferences.defaultAiAgentLabel,
    }
  }, [
    aiFeaturesEnabled,
    dialogs.toggleAIChat,
    dialogs.openSettings,
    aiAgentsStatus,
    aiGuidanceStatus,
    restoreAiGuidanceCommand,
    aiAgentPreferences.defaultAiAgent,
    aiAgentPreferences.setDefaultAiAgent,
    aiAgentPreferences.cycleDefaultAiAgent,
    aiAgentPreferences.defaultAiAgentLabel,
  ])
}
