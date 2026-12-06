import { lazy, Suspense, useState } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import type { AiAgentId, AiAgentReadiness } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import type { AppLocale } from '../lib/i18n'
import type { FileEntry, GitCommit } from '../types'
import type { DocumentListItem } from '../utils/ai-context'
import { DocumentInspector } from './DocumentInspector'
import { TableOfContentsPanel } from './TableOfContentsPanel'

export interface EditorRightPanelProps {
  showAIChat?: boolean
  showTableOfContents?: boolean
  inspectorCollapsed: boolean
  inspectorWidth: number
  editor: ReturnType<typeof useCreateBlockNote>
  defaultAiAgent?: AiAgentId
  defaultAiTarget?: AiTarget
  defaultAiAgentReadiness?: AiAgentReadiness
  defaultAiAgentReady?: boolean
  onUnsupportedAiPaste?: (message: string) => void
  inspectorEntry: FileEntry | null
  inspectorContent: string | null
  entries: FileEntry[]
  gitHistory: GitCommit[]
  documentRootPath: string
  documentRootPaths?: string[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
  onToggleInspector: () => void
  onToggleAIChat?: () => void
  onToggleTableOfContents?: () => void
  onNavigateWikilink: (target: string) => void
  onViewCommitDiff: (commitHash: string) => Promise<void>
  onToggleRawEditor?: () => void
  onOpenDocument?: (path: string) => void
  onFileCreated?: (relativePath: string) => void
  onFileModified?: (relativePath: string) => void
  onDocumentFilesChanged?: () => void
  locale?: AppLocale
}

function resolveInspectorEntry(entry: FileEntry | null, entries: FileEntry[]): FileEntry | null {
  if (!entry) return null
  return entries.find((candidate) => candidate.path === entry.path) ?? entry
}

const AiPanel = lazy(() => import('./EditorAiPanel').then(module => ({ default: module.EditorAiPanel })))

export function EditorRightPanel(options: EditorRightPanelProps) {
  const { showAIChat, showTableOfContents, inspectorCollapsed } = options
  const [hasOpenedAi, setHasOpenedAi] = useState(Boolean(showAIChat))
  if (showAIChat && !hasOpenedAi) setHasOpenedAi(true)
  const aiVisible = Boolean(showAIChat && inspectorCollapsed && !showTableOfContents)
  return <>
    {!inspectorCollapsed ? renderExpandedInspector(options) : showTableOfContents && renderTableOfContents(options)}
    {(hasOpenedAi || showAIChat) && <Suspense fallback={null}><AiPanel {...options} showAIChat={aiVisible} /></Suspense>}
  </>
}

function renderExpandedInspector(options: EditorRightPanelProps) {
  const { inspectorCollapsed, inspectorWidth, inspectorEntry, entries, gitHistory, onToggleInspector, onViewCommitDiff, locale } = options
  const currentInspectorEntry = resolveInspectorEntry(inspectorEntry, entries)
  return (
    <div className="shrink-0 flex flex-col min-h-0" style={{ width: inspectorWidth, height: '100%' }}>
      <DocumentInspector collapsed={inspectorCollapsed} onToggle={onToggleInspector} entry={currentInspectorEntry} gitHistory={gitHistory} onViewCommitDiff={onViewCommitDiff} locale={locale} />
    </div>
  )
}

function renderTableOfContents(options: EditorRightPanelProps) {
  const { editor, inspectorContent, inspectorEntry, inspectorWidth, entries, locale, onToggleTableOfContents } = options
  const currentInspectorEntry = resolveInspectorEntry(inspectorEntry, entries)
  return (
    <div className="shrink-0 flex flex-col min-h-0" style={{ width: inspectorWidth, minWidth: 240, height: '100%' }}>
      <TableOfContentsPanel editor={editor} entry={currentInspectorEntry} locale={locale} onClose={() => onToggleTableOfContents?.()} sourceContent={inspectorContent} />
    </div>
  )
}
