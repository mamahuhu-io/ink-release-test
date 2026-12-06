import { AppAiWorkspaceSurface } from '../components/LazyAppSurfaces'
import type { useAiWorkspacePublishedContext } from '../hooks/useAiWorkspacePublishedContext'
import type { AiWorkspaceConversationSetting } from '../types'
import type { DocumentApplicationOptions } from './documentSurfaceTypes'

interface SidebarOptions {
settingsLoaded: DocumentApplicationOptions['settingsLoaded']
visibleEntries: DocumentApplicationOptions['visibleEntries']
documentActions: DocumentApplicationOptions['documentActions']
effectiveShowAIChat: DocumentApplicationOptions['effectiveShowAIChat']
aiAgentsStatus: DocumentApplicationOptions['aiAgentsStatus']
aiAgentPreferences: DocumentApplicationOptions['aiAgentPreferences']
handleActiveAiWorkspaceConversationChange: DocumentApplicationOptions['handleActiveAiWorkspaceConversationChange']
handleActiveAiWorkspaceTargetChange: DocumentApplicationOptions['handleActiveAiWorkspaceTargetChange']
closeAIChat: DocumentApplicationOptions['closeAIChat']
handleOpenAiSettings: DocumentApplicationOptions['handleOpenAiSettings']
setToastMessage: DocumentApplicationOptions['setToastMessage']
documentChangeBridge: DocumentApplicationOptions['documentChangeBridge']
aiGuidanceStatus: DocumentApplicationOptions['aiGuidanceStatus']
activeEditorDocumentRootPath: DocumentApplicationOptions['activeEditorDocumentRootPath']
appLocale: DocumentApplicationOptions['appLocale']
aiDocumentList: ReturnType<typeof useAiWorkspacePublishedContext>['documentList']
aiDocumentListFilter: ReturnType<typeof useAiWorkspacePublishedContext>['documentListFilter']
handleAiWorkspaceConversationsChange: (conversations: AiWorkspaceConversationSetting[]) => void
aiWorkspaceModelProviders: NonNullable<DocumentApplicationOptions['settings']['ai_model_providers']>
aiWorkspaceConversationSettings: DocumentApplicationOptions['settings']['ai_workspace_conversations']
aiWorkspaceInitialConversationId: string | undefined
aiWorkspaceActiveEntry: DocumentApplicationOptions['documentActions']['tabs'][number]['entry'] | null
aiWorkspaceActiveDocumentContent: string | null
aiWorkspaceOpenTabs: DocumentApplicationOptions['visibleEntries']
handleRestoreAiGuidance: (() => void) | undefined
}

export function DocumentAiSidebar(options: SidebarOptions) {
  const { settingsLoaded, visibleEntries, documentActions, effectiveShowAIChat, aiAgentsStatus, aiAgentPreferences, handleActiveAiWorkspaceConversationChange, handleActiveAiWorkspaceTargetChange, closeAIChat, handleOpenAiSettings, setToastMessage, documentChangeBridge, aiGuidanceStatus, activeEditorDocumentRootPath, appLocale, aiDocumentList, aiDocumentListFilter, handleAiWorkspaceConversationsChange, aiWorkspaceModelProviders, aiWorkspaceConversationSettings, aiWorkspaceInitialConversationId, aiWorkspaceActiveEntry, aiWorkspaceActiveDocumentContent, aiWorkspaceOpenTabs, handleRestoreAiGuidance } = options
  return (<AppAiWorkspaceSurface
      mode="side"
      open={effectiveShowAIChat}
      aiAgentsStatus={aiAgentsStatus}
      aiModelProviders={aiWorkspaceModelProviders}
      conversationSettings={aiWorkspaceConversationSettings}
      conversationSettingsReady={settingsLoaded}
      defaultAiAgent={aiAgentPreferences.defaultAiAgent}
      defaultAiTarget={aiAgentPreferences.defaultAiTarget}
      defaultAiAgentReadiness={aiAgentPreferences.defaultAiAgentReadiness}
      defaultAiAgentReady={aiAgentPreferences.defaultAiAgentReady}
      initialActiveConversationId={aiWorkspaceInitialConversationId}
      activeEntry={aiWorkspaceActiveEntry}
      activeDocumentContent={aiWorkspaceActiveDocumentContent}
      entries={visibleEntries}
      openTabs={aiWorkspaceOpenTabs}
      documentList={aiDocumentList}
      documentListFilter={aiDocumentListFilter}
      onActiveConversationChange={handleActiveAiWorkspaceConversationChange}
      onActiveTargetChange={handleActiveAiWorkspaceTargetChange}
      onClose={closeAIChat}
      onConversationSettingsChange={handleAiWorkspaceConversationsChange}
      onOpenAiSettings={handleOpenAiSettings}
      onOpenDocument={documentActions.handleNavigateWikilink}
      onRestoreAiGuidance={handleRestoreAiGuidance}
      onUnsupportedAiPaste={setToastMessage}
      onFileCreated={documentChangeBridge.handleAgentFileCreated}
      onFileModified={documentChangeBridge.handleAgentFileModified}
      onDocumentFilesChanged={documentChangeBridge.handleAgentFilesChanged}
      aiGuidanceStatus={aiGuidanceStatus}
      documentRootPath={activeEditorDocumentRootPath}
      documentRootPaths={activeEditorDocumentRootPath ? [activeEditorDocumentRootPath] : []}
      locale={appLocale}
    />)
}
