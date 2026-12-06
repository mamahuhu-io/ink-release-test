import './Editor.css'
import './EditorTheme.css'
import { isMarkdownEntry } from '../utils/typeDefinitions'
import { DocumentEditorMenuBridge, type DocumentEditorMenuProps } from './document-chrome/DocumentEditorMenuBridge'
import { deriveEditorContentState } from './editor-content/editorContentState'
import { useEffect, useCallback, memo, useState, type ReactNode } from 'react'

import type { ImageImportError } from '../hooks/useImageDrop'
import { DEFAULT_AI_AGENT, type AiAgentId, type AiAgentReadiness } from '../lib/aiAgents'
import type { AiTarget } from '../lib/aiTargets'
import { translate, type AppLocale } from '../lib/i18n'

import type { FileEntry, GitCommit, DocumentWidthMode, DocumentStatus } from '../types'
import type { DocumentListItem } from '../utils/ai-context'

import type { CommitDiffRequest } from '../hooks/useDiffMode'

import { useRightPanelExclusion } from './useRightPanelExclusion'
import type { RawEditorFindRequest } from './RawEditorFindBar'

import { useRegisterEditorContentFlushes } from './editorContentFlushRegistration'

import { useEditorPdfExport } from './useEditorPdfExport'
import type { DocumentPdfExportSource } from '../utils/documentPdfExport'
import type { RichEditorBlockTypeDefinition } from '../utils/richEditorBlockTypes'

import { useTurnCurrentBlockIntoCommand } from './useTurnCurrentBlockIntoCommand'
import { createEditorFindSession } from './editorFindSession'

import { trackEvent } from '../lib/telemetry'
import { useEditorSetup } from './useDocumentEditorSetup'
import { EditorLayout } from './DocumentEditorLayout'

export interface Tab {
  entry: FileEntry
  content: string
}

export interface EditorProps extends DocumentEditorMenuProps {
  tabs: Tab[]
  activeTabPath: string | null
  isDocumentContentLoading?: boolean
  entries: FileEntry[]
  onNavigateWikilink: (target: string) => void
  onUnsupportedAiPaste?: (message: string) => void
  onLoadDiff?: (path: string) => Promise<string>
  onLoadDiffAtCommit?: (path: string, commitHash: string) => Promise<string>
  pendingCommitDiffRequest?: CommitDiffRequest | null
  onPendingCommitDiffHandled?: (requestId: number) => void
  getDocumentStatus?: (path: string) => DocumentStatus
  onCreateDocument?: () => void
  inspectorCollapsed: boolean
  onToggleInspector: () => void
  inspectorWidth: number
  defaultAiAgent?: AiAgentId
  defaultAiTarget?: AiTarget
  defaultAiAgentReadiness?: AiAgentReadiness
  defaultAiAgentReady?: boolean
  onInspectorResize: (delta: number) => void
  inspectorEntry: FileEntry | null
  inspectorContent: string | null
  gitHistory: GitCommit[]
  showAIChat?: boolean
  onToggleAIChat?: () => void
  aiWorkspaceSurface?: ReactNode
  documentRootPath?: string
  documentRootPaths?: string[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  onCopyDeepLink?: (entry: FileEntry) => void
  onCopyGitUrl?: (entry: FileEntry) => void
  onOpenExternalFile?: (path: string) => void
  onDeleteDocument?: (path: string) => void
  onContentChange?: (path: string, content: string) => void
  onSave?: () => void
  /** Called when the user explicitly renames the filename from the breadcrumb. */
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  documentWidth?: DocumentWidthMode
  onToggleDocumentWidth?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
  onGoBack?: () => void
  onGoForward?: () => void
  leftPanelsCollapsed?: boolean
  /** Mutable ref that Editor registers its raw-mode toggle into, for command palette access. */
  rawToggleRef?: React.MutableRefObject<() => void>
  /** Mutable ref that Editor registers editor find commands into, for shortcuts and menus. */
  findInDocumentRef?: React.MutableRefObject<((options?: { replace?: boolean }) => void) | null>
  /** Mutable ref that Editor registers its diff-mode toggle into, for command palette access. */
  diffToggleRef?: React.MutableRefObject<() => void>
  /** Mutable ref that Editor registers its table-of-contents toggle into, for app shortcuts and menus. */
  tableOfContentsToggleRef?: React.MutableRefObject<() => void>
  /** Mutable ref that Editor registers the PDF export command into, for command palette and native menu access. */
  pdfExportRef?: React.MutableRefObject<((source?: DocumentPdfExportSource) => void) | null>
  /** Mutable ref that Editor registers focused-block type changes into, for command palette access. */
  turnCurrentBlockIntoRef?: React.MutableRefObject<((target: RichEditorBlockTypeDefinition) => void) | null>
  /** Emits short user-visible messages for editor actions. */
  onToast?: (message: string | null) => void
  onFileCreated?: (relativePath: string) => void
  onFileModified?: (relativePath: string) => void
  onDocumentFilesChanged?: () => void
  /** Whether the active note has a merge conflict. */
  isConflicted?: boolean
  /** Resolve conflict by keeping the local version. */
  onKeepMine?: (path: string) => void
  /** Resolve conflict by keeping the remote version. */
  onKeepTheirs?: (path: string) => void
  /** Registers a hook that flushes pending rich-editor changes into app state before external actions. */
  flushPendingEditorContentRef?: React.MutableRefObject<((path: string) => void) | null>
  /** Registers a hook that flushes the raw editor buffer into app state before external actions. */
  flushPendingRawContentRef?: React.MutableRefObject<((path: string) => void) | null>
  locale?: AppLocale
}

function imageImportErrorMessage(error: ImageImportError, locale: AppLocale | undefined): string {
  if (error.kind === 'remote-download') {
    return translate(locale ?? 'en', 'editor.imageImport.remoteDownloadFailed', {
      failedCount: error.failedCount,
      totalCount: error.totalCount,
    })
  }
  return translate(locale ?? 'en', 'editor.imageImport.unsupportedHeic', {
    filename: error.fileName,
  })
}

    function nextFindRequest(current: RawEditorFindRequest | null, path: string, replace: boolean): RawEditorFindRequest {
      return {
        id: (current?.id ?? 0) + 1,
        path,
        replace,
        session: createEditorFindSession({
          ...(current?.path === path ? current.session?.read() : undefined),
          open: true,
          replace,
        }),
      }
    }

function usesHtmlPreview(
  { 'isHtmlPreview': active }: Pick<ReturnType<typeof deriveEditorContentState>, 'isHtmlPreview'>,
): boolean {
  return active
}

    function editorFindTarget(activeTab: Tab, rawMode: boolean, replace: boolean) {
      const state = deriveEditorContentState({ activeTab, entries: [activeTab.entry], rawMode })
      const sourceFind = replace || usesHtmlPreview(state) || state.isSheet
      const mode = rawMode || sourceFind || state.effectiveRawMode ? 'source' : 'rendered'
      return { sourceFind, mode }
    }

    function useEditorFindCommand({
      activeTab,
      findInDocumentRef,
      handleToggleRawExclusive,
      rawMode,
    }: {
      activeTab: Tab | null
      findInDocumentRef?: EditorProps['findInDocumentRef']
      handleToggleRawExclusive: () => void
      rawMode: boolean
    }): RawEditorFindRequest | null {
      const [findRequest, setFindRequest] = useState<RawEditorFindRequest | null>(null)
      const handleFindInDocument = useCallback(
        (options: { replace?: boolean } = {}) => {
        if (!activeTab || activeTab.entry.fileKind === 'binary') return
        const { sourceFind, mode } = editorFindTarget(activeTab, rawMode, options.replace === true)
        if (!rawMode && sourceFind) handleToggleRawExclusive()
        trackEvent('note_find_opened', { mode, action: options.replace === true ? 'replace' : 'find' })

        setFindRequest(current => nextFindRequest(current, activeTab.entry.path, options.replace === true))
        },
        [activeTab, handleToggleRawExclusive, rawMode],
      )

      useEffect(() => {
        if (!findInDocumentRef) return

        findInDocumentRef.current = handleFindInDocument
        return () => {
          if (findInDocumentRef.current === handleFindInDocument) {
            findInDocumentRef.current = null
          }
        }
      }, [findInDocumentRef, handleFindInDocument])

      return findRequest
    }

type EditorRuntime = ReturnType<typeof useEditorSetup>

type EditorLayoutProps = Parameters<typeof EditorLayout>[0]

function buildEditorLayoutProps(
  props: EditorProps,
  runtime: EditorRuntime,
  findRequest: RawEditorFindRequest | null,
): EditorLayoutProps {
  return {
    ...props,
    ...runtime,
    activeTabPath: props.activeTabPath,
    defaultAiAgent: props.defaultAiAgent ?? DEFAULT_AI_AGENT,
    defaultAiAgentReady: props.defaultAiAgentReady ?? true,
    findRequest,
  }
}

export const Editor = memo(function Editor(props: EditorProps) {
  const { locale, onToast } = props
  const handleImageImportError = useCallback(
    (error: ImageImportError) => {
    onToast?.(imageImportErrorMessage(error, locale))
    },
    [locale, onToast],
  )
  const runtime = useEditorSetup({
    tabs: props.tabs,
    activeTabPath: props.activeTabPath,
    documentRootPath: props.documentRootPath,
    onContentChange: props.onContentChange,
    onLoadDiff: props.onLoadDiff,
    onLoadDiffAtCommit: props.onLoadDiffAtCommit,
    pendingCommitDiffRequest: props.pendingCommitDiffRequest,
    onPendingCommitDiffHandled: props.onPendingCommitDiffHandled,
    getDocumentStatus: props.getDocumentStatus,
    rawToggleRef: props.rawToggleRef,
    diffToggleRef: props.diffToggleRef,
    onImageImportError: handleImageImportError,
  })
  const findRequest = useEditorFindCommand({
    activeTab: runtime.activeTab,
    findInDocumentRef: props.findInDocumentRef,
    handleToggleRawExclusive: runtime.handleToggleRawExclusive,
    rawMode: runtime.rawMode,
  })
  useTurnCurrentBlockIntoCommand({
    activeTab: runtime.activeTab,
    diffMode: runtime.diffMode,
    editor: runtime.editor,
    rawMode: runtime.rawMode,
    turnCurrentBlockIntoRef: props.turnCurrentBlockIntoRef,
  })
  const handleExportPdf = useEditorPdfExport({
    activeTab: runtime.activeTab,
    diffMode: runtime.diffMode,
    handleToggleDiffExclusive: runtime.handleToggleDiffExclusive,
    handleToggleRawExclusive: runtime.handleToggleRawExclusive,
    locale: props.locale,
    onToast: props.onToast,
    pdfExportRef: props.pdfExportRef,
    rawMode: runtime.rawMode,
  })
  useRegisterEditorContentFlushes({
    activeTab: runtime.activeTab,
    flushPendingEditorChange: runtime.flushPendingEditorChange,
    flushPendingEditorContentRef: props.flushPendingEditorContentRef,
    sheetFlushRef: runtime.sheetFlushRef,
    rawLatestContentRef: runtime.rawLatestContentRef,
    rawMode: runtime.rawMode,
    onContentChange: props.onContentChange,
    flushPendingRawContentRef: props.flushPendingRawContentRef,
  })
  const rightPanel = useRightPanelExclusion(props)
  const { tableOfContentsToggleRef } = props
  useEffect(() => {
    if (tableOfContentsToggleRef) {
      tableOfContentsToggleRef.current = rightPanel.handleToggleTableOfContents
    }
  }, [tableOfContentsToggleRef, rightPanel.handleToggleTableOfContents])

  const menuContent = deriveEditorContentState({ activeTab: runtime.activeTab, entries: props.entries, rawMode: runtime.rawMode })
  const menuHasText = Boolean(runtime.activeTab && runtime.activeTab.entry.fileKind !== 'binary' && !menuContent.isDeletedPreview)
  const menuRich = menuHasText && !menuContent.effectiveRawMode && !usesHtmlPreview(menuContent) && !menuContent.isSheet && !runtime.diffMode
  return (
    <>
    <DocumentEditorMenuBridge key={runtime.activeTab?.entry.path ?? 'empty'} editor={runtime.editor}
      editorMenuCommandRef={props.editorMenuCommandRef} onEditorMenuStateChange={props.onEditorMenuStateChange} locale={props.locale}
      state={{ renameAvailable: Boolean(menuHasText && runtime.activeTab && isMarkdownEntry(runtime.activeTab.entry)), rich: menuRich, source: menuContent.effectiveRawMode, sourceAvailable: menuHasText && !menuContent.isNonMarkdownText,
        outline: rightPanel.showTableOfContents, outlineAvailable: menuRich, diff: runtime.diffMode,
        exportAvailable: menuHasText && !menuContent.isNonMarkdownText && !menuContent.isSheet }} />
    <EditorLayout
      {...buildEditorLayoutProps(props, runtime, findRequest)}
      onImageImportError={handleImageImportError}
      onToggleInspector={rightPanel.handleToggleInspectorPanel}
      showAIChat={props.showAIChat}
      onToggleAIChat={props.onToggleAIChat ? rightPanel.handleToggleAIChatPanel : undefined}
      showTableOfContents={rightPanel.showTableOfContents}
      onToggleTableOfContents={rightPanel.handleToggleTableOfContents}
      onExportPdf={handleExportPdf}
    />
    </>
  )
})
