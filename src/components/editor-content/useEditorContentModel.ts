import type React from 'react'
import { useMemo } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import type { AppLocale } from '../../lib/i18n'
import type { DocumentWidthMode, DocumentStatus, FileEntry } from '../../types'
import { useEditorTheme } from '../../hooks/useTheme'
import { deriveEditorContentState } from './editorContentState'
import type { RawEditorFindRequest } from '../RawEditorFindBar'
import type { ImageImportError } from '../../hooks/useImageDrop'

export interface Tab {
  entry: FileEntry
  content: string
}

export interface EditorContentProps {
  activeTab: Tab | null
  activeTabPath: string | null
  isLoadingNewTab: boolean
  isDocumentContentLoading?: boolean
  entries: FileEntry[]
  editor: ReturnType<typeof useCreateBlockNote>
  diffMode: boolean
  diffContent: string | null
  diffLoading: boolean
  richEditorContentReady: boolean
  onToggleDiff: () => void
  rawMode: boolean
  onToggleRaw: () => void
  onRawContentChange?: (path: string, content: string) => void
  onSave?: () => void
  activeStatus: DocumentStatus
  showDiffToggle: boolean
  showAIChat?: boolean
  onToggleAIChat?: () => void
  showTableOfContents?: boolean
  onToggleTableOfContents?: () => void
  inspectorCollapsed: boolean
  onToggleInspector: () => void
  onNavigateWikilink: (target: string) => void
  onEditorChange?: () => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  onCopyDeepLink?: (entry: FileEntry) => void
  onCopyGitUrl?: (entry: FileEntry) => void
  onExportPdf?: () => void
  onDeleteDocument?: (path: string) => void
  documentRootPath?: string
  rawModeContent?: string | null
  findRequest?: RawEditorFindRequest | null
  rawLatestContentRef?: React.MutableRefObject<string | null>
  sheetFlushRef?: React.MutableRefObject<((path: string) => void) | null>
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  documentWidth?: DocumentWidthMode
  onToggleDocumentWidth?: () => void
  isConflicted?: boolean
  onKeepMine?: (path: string) => void
  onKeepTheirs?: (path: string) => void
  onImageImportError?: (error: ImageImportError) => void
  locale?: AppLocale
}

export function useEditorContentModel(props: EditorContentProps) {
  const {
    activeTab,
    entries,
    rawMode,
    diffMode,
  } = props

  const { cssVars } = useEditorTheme()
  const {
    isDeletedPreview,
    isHtmlPreview,
    isNonMarkdownText,
    isSheet,
    effectiveRawMode,
    showEditor: showContentEditor,
    path,
    wordCount,
  } = useMemo(() => deriveEditorContentState({
    activeTab,
    entries,
    rawMode,
  }), [activeTab, entries, rawMode])
  const showEditor = !diffMode && showContentEditor
  const documentActions: Partial<EditorContentProps> = {
    onCopyDeepLink: undefined,
  }

  return {
    ...props,
    ...documentActions,
    cssVars,
    isDeletedPreview,
    isHtmlPreview,
    isSheet,
    effectiveRawMode,
    forceRawMode: isNonMarkdownText || isDeletedPreview,
    showEditor,
    path,
    wordCount,
  }
}
