import { useCallback, useMemo } from 'react'
import { isTauri } from '../mock-tauri/index'
import {
  getAiAgentDefinition,
  getNextAiAgentId,
  type AiAgentId,
  type AiAgentsStatus,
} from '../lib/aiAgents'
import {
  agentTargetId,
  resolveAiTargetReadiness,
  resolveAiTarget,
  targetAgent,
} from '../lib/aiTargets'
import { translate, type AppLocale } from '../lib/i18n'
import type { Settings } from '../types'

interface UseAiAgentPreferencesArgs {
  settings: Settings
  settingsLoaded: boolean
  saveSettings: (settings: Settings) => void
  aiAgentsStatus: AiAgentsStatus
  locale?: AppLocale
  onToast?: (message: string) => void
}

export function useAiAgentPreferences({
  settings,
  settingsLoaded,
  saveSettings,
  aiAgentsStatus,
  onToast,
  locale = 'en',
}: UseAiAgentPreferencesArgs) {
  const defaultAiTarget = useMemo(() => resolveAiTarget(settings), [settings])
  const targetAgentId = targetAgent(defaultAiTarget)

  const defaultAiAgentLabel = defaultAiTarget.label
  const defaultAiTargetReadiness = resolveAiTargetReadiness(defaultAiTarget, aiAgentsStatus, {
    settingsLoaded,
    tauri: isTauri(),
  })

  const setDefaultAiAgent = useCallback((agent: AiAgentId) => {
    saveSettings({
      ...settings,
      default_ai_target: agentTargetId(agent),
    })
    onToast?.(translate(locale, 'status.ai.defaultAgent', { agent: getAiAgentDefinition(agent).label, version: '' }))
  }, [locale, onToast, saveSettings, settings])

  const setDefaultAiTarget = useCallback((targetId: string) => {
    const nextSettings = { ...settings, default_ai_target: targetId }
    saveSettings(nextSettings)
    onToast?.(translate(locale, 'status.ai.defaultTarget', { target: resolveAiTarget(nextSettings).label }))
  }, [locale, onToast, saveSettings, settings])

  const cycleDefaultAiAgent = useCallback(() => {
    setDefaultAiAgent(getNextAiAgentId(targetAgentId))
  }, [setDefaultAiAgent, targetAgentId])

  return {
    defaultAiAgent: targetAgentId,
    defaultAiTarget,
    defaultAiAgentLabel,
    defaultAiAgentReadiness: defaultAiTargetReadiness.readiness,
    defaultAiAgentReady: defaultAiTargetReadiness.ready,
    defaultAiTargetReady: defaultAiTargetReadiness.ready,
    setDefaultAiAgent,
    setDefaultAiTarget,
    cycleDefaultAiAgent,
  }
}
