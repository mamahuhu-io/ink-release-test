import type { AiAgentId, AiAgentReadiness, AiAgentsStatus } from '../lib/aiAgents'
import type { AiModelProvider, AiTarget } from '../lib/aiTargets'
import type { AppLocale } from '../lib/i18n'
import type { DocumentListItem } from '../utils/ai-context'
import type { AiGuidanceStatus } from '../lib/aiGuidance'
import type { AiWorkspaceConversationSetting, FileEntry } from '../types'
import { AiWorkspace } from './AiWorkspace'

interface AppAiWorkspaceSurfaceProps {
  activeEntry?: FileEntry | null
  activeDocumentContent?: string | null
  aiAgentsStatus: AiAgentsStatus
  aiModelProviders?: AiModelProvider[]
  conversationSettings?: AiWorkspaceConversationSetting[] | null
  conversationSettingsReady?: boolean
  defaultAiAgent: AiAgentId
  defaultAiAgentReadiness: AiAgentReadiness
  defaultAiAgentReady: boolean
  defaultAiTarget?: AiTarget
  entries: FileEntry[]
  initialActiveConversationId?: string
  locale: AppLocale
  mode: 'docked' | 'side' | 'window'
  documentList: DocumentListItem[]
  documentListFilter: { type: string | null; query: string }
  onActiveConversationChange?: (id: string) => void
  onActiveTargetChange?: (target: AiTarget) => void
  onClose: () => void
  onConversationSettingsChange?: (conversations: AiWorkspaceConversationSetting[]) => void
  onDock?: () => void
  onFileCreated?: (relativePath: string) => void
  onFileModified?: (relativePath: string) => void
  onOpenAiSettings?: () => void
  onOpenDocument?: (path: string) => void
  onPopOut?: (context?: { activeConversationId?: string }) => void
  onRestoreAiGuidance?: () => void
  onUnsupportedAiPaste?: (message: string) => void
  onDocumentFilesChanged?: () => void
  open: boolean
  openTabs: FileEntry[]
  aiGuidanceStatus?: AiGuidanceStatus
  documentRootPath: string
  documentRootPaths?: string[]
}

export function AppAiWorkspaceSurface(options: AppAiWorkspaceSurfaceProps) {
  return <AiWorkspace {...options} />
}
