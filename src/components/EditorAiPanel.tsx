import { useEffect } from 'react'
import { documentDirectory } from '../utils/documentDirectory'
import type { EditorRightPanelProps } from './EditorRightPanel'
import { DEFAULT_AI_AGENT } from '../lib/aiAgents'
import { AiPanelView } from './AiPanel'
import { useAiPanelController, type AiPanelController } from './useAiPanelController'
import { NEW_AI_CHAT_EVENT } from '../utils/aiPromptBridge'

type AiPanelSectionProps = Pick<
  EditorRightPanelProps,
  | 'defaultAiAgent'
  | 'defaultAiAgentReadiness'
  | 'defaultAiAgentReady'
  | 'defaultAiTarget'
  | 'entries'
  | 'inspectorEntry'
  | 'inspectorWidth'
  | 'locale'
  | 'onOpenDocument'
  | 'onToggleAIChat'
  | 'onUnsupportedAiPaste'
> & {
  controller: AiPanelController
}

function AiPanelSection(options: AiPanelSectionProps) {
  const { controller, defaultAiAgent = DEFAULT_AI_AGENT, defaultAiAgentReadiness, defaultAiAgentReady = true, defaultAiTarget, entries, inspectorEntry, inspectorWidth, locale, onOpenDocument, onToggleAIChat, onUnsupportedAiPaste } = options
  return (
    <div className="shrink-0 flex flex-col min-h-0" style={{ width: inspectorWidth, minWidth: 240, height: '100%' }}>
      <AiPanelView
        controller={controller}
        onClose={() => onToggleAIChat?.()}
        onOpenDocument={onOpenDocument}
        onUnsupportedAiPaste={onUnsupportedAiPaste}
        defaultAiAgent={defaultAiAgent}
        defaultAiTarget={defaultAiTarget}
        defaultAiAgentReadiness={defaultAiAgentReadiness}
        defaultAiAgentReady={defaultAiAgentReady}
        locale={locale}
        activeEntry={inspectorEntry}
        entries={entries}
      />
    </div>
  )
}

function editorDocumentScope(filePath: string | undefined, contextRoot: string) {
  if (!filePath) return { documentRootPath: contextRoot, allowedRoots: [], writableRoots: [] }
  return { documentRootPath: documentDirectory(filePath), allowedRoots: [filePath], writableRoots: [filePath] }
}

function usePersistentAiPanelController(
  options: Pick<
  EditorRightPanelProps,
  | 'showAIChat'
  | 'defaultAiAgent'
  | 'defaultAiTarget'
  | 'defaultAiAgentReadiness'
  | 'defaultAiAgentReady'
  | 'inspectorEntry'
  | 'inspectorContent'
  | 'entries'
  | 'documentRootPath'
  | 'documentRootPaths'
  | 'documentList'
  | 'documentListFilter'
  | 'locale'
  | 'onOpenDocument'
  | 'onFileCreated'
  | 'onFileModified'
  | 'onDocumentFilesChanged'
  >,
): AiPanelController {
  const { showAIChat, defaultAiAgent = DEFAULT_AI_AGENT, defaultAiTarget, defaultAiAgentReadiness, defaultAiAgentReady = true, inspectorEntry, inspectorContent, entries, documentRootPath, documentRootPaths, documentList, documentListFilter, locale, onOpenDocument, onFileCreated, onFileModified, onDocumentFilesChanged } = options
  return useAiPanelController({
    documentRootPath: documentRootPath,
    documentRootPaths: documentRootPaths,
    documentScope: editorDocumentScope(inspectorEntry?.path, documentRootPath),
    defaultAiAgent,
    defaultAiTarget,
    defaultAiAgentReady,
    defaultAiAgentReadiness,
    activeEntry: showAIChat ? inspectorEntry : null,
    activeDocumentContent: showAIChat ? inspectorContent : null,
    entries: showAIChat ? entries : undefined,
    documentList: showAIChat ? documentList : undefined,
    documentListFilter: showAIChat ? documentListFilter : undefined,
    locale,
    onOpenDocument,
    onFileCreated,
    onFileModified,
    onDocumentFilesChanged,
  })
}

export function EditorAiPanel(options: EditorRightPanelProps) {
  const { showAIChat, inspectorWidth, defaultAiAgent = DEFAULT_AI_AGENT, defaultAiTarget, defaultAiAgentReadiness, defaultAiAgentReady = true, onUnsupportedAiPaste, inspectorEntry, inspectorContent, entries, documentRootPath, documentRootPaths, documentList, documentListFilter, onToggleAIChat, onOpenDocument, onFileCreated, onFileModified, onDocumentFilesChanged, locale } = options
  const aiPanelController = usePersistentAiPanelController({
    showAIChat,
    defaultAiAgent,
    defaultAiTarget,
    defaultAiAgentReadiness,
    defaultAiAgentReady,
    inspectorEntry,
    inspectorContent,
    entries,
    documentRootPath,
    documentRootPaths,
    documentList,
    documentListFilter,
    locale,
    onOpenDocument,
    onFileCreated,
    onFileModified,
    onDocumentFilesChanged,
  })
  const { handleNewChat } = aiPanelController

  useEffect(() => {
    const handleRequestedNewChat = () => {
      handleNewChat()
    }

    window.addEventListener(NEW_AI_CHAT_EVENT, handleRequestedNewChat)
    return () => window.removeEventListener(NEW_AI_CHAT_EVENT, handleRequestedNewChat)
  }, [handleNewChat])

  return showAIChat ? <AiPanelSection controller={aiPanelController}
    defaultAiAgent={defaultAiAgent} defaultAiAgentReadiness={defaultAiAgentReadiness}
    defaultAiAgentReady={defaultAiAgentReady} defaultAiTarget={defaultAiTarget}
    entries={entries} inspectorEntry={inspectorEntry} inspectorWidth={inspectorWidth}
    locale={locale} onOpenDocument={onOpenDocument} onToggleAIChat={onToggleAIChat}
    onUnsupportedAiPaste={onUnsupportedAiPaste} /> : null
}

