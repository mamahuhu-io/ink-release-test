import { useCallback } from 'react'
import { useAiWorkspacePublishedContext } from '../hooks/useAiWorkspacePublishedContext'
import type { AiWorkspaceConversationSetting } from '../types'
import { DocumentAiSidebar } from './DocumentAiSidebar'
import type { DocumentApplicationOptions } from './documentSurfaceTypes'

export function useDocumentAiSurface(options: DocumentApplicationOptions) {
  const { settingsLoaded, aiFeaturesEnabled, activeTab, allDocumentsFileVisibility, aiWorkspaceWindowContext, effectiveSelection, visibleEntries, documentActions, saveSettings, settings, lastAiWorkspaceConversationId, restoreAiGuidance, effectiveShowAIChat, aiAgentsStatus, aiAgentPreferences, handleActiveAiWorkspaceConversationChange, handleActiveAiWorkspaceTargetChange, closeAIChat, handleOpenAiSettings, setToastMessage, documentChangeBridge, aiGuidanceStatus, resolvedPath, appLocale } = options
  const {
    documentList: aiDocumentList,
    documentListFilter: aiDocumentListFilter,
  } = useAiWorkspacePublishedContext({
    enabled: settingsLoaded && aiFeaturesEnabled,
    activeTab,
    allDocumentsFileVisibility,
    context: aiWorkspaceWindowContext,
    effectiveSelection,
    entries: visibleEntries,
    tabs: documentActions.tabs,
  })

  const handleAiWorkspaceConversationsChange = useCallback((conversations: AiWorkspaceConversationSetting[]) => {
    void saveSettings({ ...settings, ai_workspace_conversations: conversations })
  }, [saveSettings, settings])
  const { aiWorkspaceModelProviders, aiWorkspaceConversationSettings, aiWorkspaceInitialConversationId } = aiConversationPreferences(settings, lastAiWorkspaceConversationId)
  const { aiWorkspaceActiveEntry, aiWorkspaceActiveDocumentContent, aiWorkspaceOpenTabs } = aiEditorContext(activeTab, documentActions)
  const handleRestoreAiGuidance = aiFeaturesEnabled
    ? () => { void restoreAiGuidance() }
    : undefined
  const activeEditorDocumentRootPath = resolvedPath
  const aiWorkspaceSurface = (
    <DocumentAiSidebar {...{ settingsLoaded, visibleEntries, documentActions, effectiveShowAIChat, aiAgentsStatus, aiAgentPreferences, handleActiveAiWorkspaceConversationChange, handleActiveAiWorkspaceTargetChange, closeAIChat, handleOpenAiSettings, setToastMessage, documentChangeBridge, aiGuidanceStatus, activeEditorDocumentRootPath, appLocale, aiDocumentList, aiDocumentListFilter, handleAiWorkspaceConversationsChange, aiWorkspaceModelProviders, aiWorkspaceConversationSettings, aiWorkspaceInitialConversationId, aiWorkspaceActiveEntry, aiWorkspaceActiveDocumentContent, aiWorkspaceOpenTabs, handleRestoreAiGuidance }} />
  )
  return { aiDocumentList, aiDocumentListFilter, aiWorkspaceSurface }
}

function aiConversationPreferences(settings: DocumentApplicationOptions['settings'], conversationId: string | null) {
  return {
    aiWorkspaceModelProviders: settings.ai_model_providers ?? [],
    aiWorkspaceConversationSettings: settings.ai_workspace_conversations ?? null,
    aiWorkspaceInitialConversationId: conversationId ?? undefined,
  }
}

function aiEditorContext(activeTab: DocumentApplicationOptions['activeTab'], documentActions: DocumentApplicationOptions['documentActions']) {
  return {
    aiWorkspaceActiveEntry: activeTab?.entry ?? null,
    aiWorkspaceActiveDocumentContent: activeTab?.content ?? null,
    aiWorkspaceOpenTabs: documentActions.tabs.map(tab => tab.entry),
  }
}
