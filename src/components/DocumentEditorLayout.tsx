import type { ReactNode } from 'react'

import type { useCreateBlockNote } from '@blocknote/react'

import type { AiAgentId, AiAgentReadiness } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import { translate, type AppLocale } from '../lib/i18n'

import type { FileEntry, GitCommit, DocumentWidthMode, DocumentStatus } from '../types'
import type { DocumentListItem } from '../utils/ai-context'
import { ResizeHandle } from './ResizeHandle'

import { useDragRegion } from '../hooks/useDragRegion'
import { formatShortcutDisplay } from '../hooks/appCommandCatalog'
import { EditorRightPanel } from './EditorRightPanel'
import { EditorContent } from './EditorContent'
import { EditorMemoryProbe } from './EditorMemoryProbe'
import { FilePreview } from './FilePreview'

import type { RawEditorFindRequest } from './RawEditorFindBar'

import type { DocumentPdfExportSource } from '../utils/documentPdfExport'

import type { Tab } from './Editor'
import type { ImageImportErrorHandler } from './useDocumentEditorSetup'

function EditorEmptyState({ locale = 'en' }: { locale?: AppLocale }) {
  const breadcrumbBarHeight = 52
  const { onMouseDown } = useDragRegion()
  const quickOpenShortcut = formatShortcutDisplay({ display: '⌘P' })
  const newDocumentShortcut = formatShortcutDisplay({ display: '⌘N' })

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div
        aria-hidden="true"
        data-tauri-drag-region
        data-testid="editor-empty-state-drag-region"
        className="shrink-0"
        onMouseDown={onMouseDown}
        style={{ height: breadcrumbBarHeight }}
      />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
        <p className="m-0 text-[15px]">{translate(locale, 'document.empty')}</p>
        <span className="text-xs text-muted-foreground">
          {translate(locale, 'editor.empty.shortcuts', {
            quickOpen: quickOpenShortcut,
            newNote: newDocumentShortcut,
          })}
        </span>
      </div>
    </div>
  )
}

    export function EditorLayout(options: {
      tabs: Tab[]
      activeTabPath: string | null
      activeTab: Tab | null
      isLoadingNewTab: boolean
      isDocumentContentLoading?: boolean
      entries: FileEntry[]
      editor: ReturnType<typeof useCreateBlockNote>
      diffMode: boolean
      diffContent: string | null
      diffLoading: boolean
      richEditorContentReady: boolean
      handleToggleDiffExclusive: () => void | Promise<void>
      rawMode: boolean
      handleToggleRawExclusive: () => void
      onContentChange?: (path: string, content: string) => void
      onSave?: () => void
      activeStatus: DocumentStatus
      showDiffToggle: boolean
      showAIChat?: boolean
      onToggleAIChat?: () => void
      aiWorkspaceSurface?: ReactNode
      showTableOfContents?: boolean
      onToggleTableOfContents?: () => void
      inspectorCollapsed: boolean
      onToggleInspector: () => void
      onNavigateWikilink: (target: string) => void
      handleEditorChange: () => void
      onRevealFile?: (path: string) => void
      onCopyFilePath?: (path: string) => void
      onCopyDeepLink?: (entry: FileEntry) => void
      onCopyGitUrl?: (entry: FileEntry) => void
      onOpenExternalFile?: (path: string) => void
      onDeleteDocument?: (path: string) => void
      documentRootPath?: string
      documentRootPaths?: string[]
      rawModeContent: string | null
      findRequest?: RawEditorFindRequest | null
      rawLatestContentRef: React.MutableRefObject<string | null>
      sheetFlushRef: React.MutableRefObject<((path: string) => void) | null>
      onRenameFilename?: (path: string, newFilenameStem: string) => void
      documentWidth?: DocumentWidthMode
      onToggleDocumentWidth?: () => void
      isConflicted?: boolean
      onKeepMine?: (path: string) => void
      onKeepTheirs?: (path: string) => void
      onInspectorResize: (delta: number) => void
      inspectorWidth: number
      defaultAiAgent: AiAgentId
      defaultAiTarget?: AiTarget
      defaultAiAgentReadiness?: AiAgentReadiness
      defaultAiAgentReady: boolean
      inspectorEntry: FileEntry | null
      inspectorContent: string | null
      gitHistory: GitCommit[]
      documentList?: DocumentListItem[]
      documentListFilter?: { type: string | null; query: string }
      handleViewCommitDiff: (commitHash: string) => Promise<void>
      onFileCreated?: (relativePath: string) => void
      onFileModified?: (relativePath: string) => void
      onDocumentFilesChanged?: () => void
      onUnsupportedAiPaste?: (message: string) => void
      onImageImportError?: ImageImportErrorHandler
      locale?: AppLocale
      onExportPdf?: (source?: DocumentPdfExportSource) => void
    }) {
      const {
      tabs,
      activeTabPath,
      activeTab,
      isLoadingNewTab,
      isDocumentContentLoading,
      entries,
      editor,
      diffMode,
      diffContent,
      diffLoading,
      richEditorContentReady,
      handleToggleDiffExclusive,
      rawMode,
      handleToggleRawExclusive,
      onContentChange,
      onSave,
      activeStatus,
      showDiffToggle,
      showAIChat,
      onToggleAIChat,
      aiWorkspaceSurface,
      showTableOfContents,
      onToggleTableOfContents,
      inspectorCollapsed,
      onToggleInspector,
      onNavigateWikilink,
      handleEditorChange,
      onRevealFile,
      onCopyFilePath,
      onCopyDeepLink,
      onCopyGitUrl,
      onExportPdf,
      onOpenExternalFile,
      onDeleteDocument,
      documentRootPath,
      documentRootPaths,
      rawModeContent,
      findRequest,
      rawLatestContentRef,
      sheetFlushRef,
      onRenameFilename,
      documentWidth,
      onToggleDocumentWidth,
      isConflicted,
      onKeepMine,
      onKeepTheirs,
      onInspectorResize,
      inspectorWidth,
      defaultAiAgent,
      defaultAiTarget,
      defaultAiAgentReadiness,
      defaultAiAgentReady,
      inspectorEntry,
      inspectorContent,
      gitHistory,
      documentList,
      documentListFilter,
      handleViewCommitDiff,
      onFileCreated,
      onFileModified,
      onDocumentFilesChanged,
      onUnsupportedAiPaste,
      onImageImportError,
      locale,
  } = options
  const activeBinaryTab = activeTab?.entry.fileKind === 'binary' ? activeTab : null
  const showEmptyState = tabs.length === 0 && activeTabPath === null && !isDocumentContentLoading

  return (
    <div className="editor flex flex-col min-h-0 overflow-hidden bg-background text-foreground">
      <div className="relative flex flex-1 min-h-0">
        {showEmptyState ? (
          <EditorEmptyState locale={locale} />
        ) : activeBinaryTab ? (
                <FilePreview
                  key={activeBinaryTab.entry.path}
                  entry={activeBinaryTab.entry}
                  locale={locale}
                  onCopyFilePath={onCopyFilePath}
                  onCopyDeepLink={onCopyDeepLink}
                  onOpenExternalFile={onOpenExternalFile}
                  onRevealFile={onRevealFile}
                />
        ) : (
          <EditorContent
              activeTab={activeTab}
              activeTabPath={activeTabPath}
              isLoadingNewTab={isLoadingNewTab}
              isDocumentContentLoading={isDocumentContentLoading}
              entries={entries}
              editor={editor}
              diffMode={diffMode}
              diffContent={diffContent}
              diffLoading={diffLoading}
              richEditorContentReady={richEditorContentReady}
              onToggleDiff={handleToggleDiffExclusive}
              rawMode={rawMode}
              onToggleRaw={handleToggleRawExclusive}
              onRawContentChange={onContentChange}
              onSave={onSave}
              activeStatus={activeStatus}
              showDiffToggle={showDiffToggle}
              showAIChat={showAIChat}
              onToggleAIChat={onToggleAIChat}
              showTableOfContents={showTableOfContents}
              onToggleTableOfContents={onToggleTableOfContents}
              inspectorCollapsed={inspectorCollapsed}
              onToggleInspector={onToggleInspector}
              onNavigateWikilink={onNavigateWikilink}
              onEditorChange={handleEditorChange}
              onRevealFile={onRevealFile}
              onCopyFilePath={onCopyFilePath}
              onCopyDeepLink={onCopyDeepLink}
              onCopyGitUrl={onCopyGitUrl}
              onExportPdf={() => onExportPdf?.('breadcrumb')}
              onDeleteDocument={onDeleteDocument}
              documentRootPath={documentRootPath}
              rawModeContent={rawModeContent}
              findRequest={findRequest}
              rawLatestContentRef={rawLatestContentRef}
              sheetFlushRef={sheetFlushRef}
              onRenameFilename={onRenameFilename}
              documentWidth={documentWidth}
              onToggleDocumentWidth={onToggleDocumentWidth}
              isConflicted={isConflicted}
              onKeepMine={onKeepMine}
              onKeepTheirs={onKeepTheirs}
              onImageImportError={onImageImportError}
              locale={locale}
            />
        )}
        {(showTableOfContents || !inspectorCollapsed) && <ResizeHandle onResize={onInspectorResize} />}
        <EditorRightPanel
          showAIChat={false}
          showTableOfContents={showTableOfContents}
          inspectorCollapsed={inspectorCollapsed}
          inspectorWidth={inspectorWidth}
          editor={editor}
          defaultAiAgent={defaultAiAgent}
          defaultAiTarget={defaultAiTarget}
          defaultAiAgentReadiness={defaultAiAgentReadiness}
          defaultAiAgentReady={defaultAiAgentReady}
          onUnsupportedAiPaste={onUnsupportedAiPaste}
          inspectorEntry={inspectorEntry}
          inspectorContent={inspectorContent}
          entries={entries}
          gitHistory={gitHistory}
          documentRootPath={documentRootPath ?? ''}
          documentRootPaths={documentRootPaths}
          documentList={documentList}
          documentListFilter={documentListFilter}
          onToggleInspector={onToggleInspector}
          onToggleAIChat={onToggleAIChat}
          onToggleTableOfContents={onToggleTableOfContents}
          onNavigateWikilink={onNavigateWikilink}
          onViewCommitDiff={handleViewCommitDiff}
          onToggleRawEditor={handleToggleRawExclusive}
          onOpenDocument={onNavigateWikilink}
          onFileCreated={onFileCreated}
          onFileModified={onFileModified}
          onDocumentFilesChanged={onDocumentFilesChanged}
          locale={locale}
        />
        {showAIChat && aiWorkspaceSurface}
      </div>
      <EditorMemoryProbe entries={entries} documentRootPath={documentRootPath} locale={locale} />
    </div>
  )
}
