import { createDocumentEditorExtensions } from './richEditorExtensions'
import { useRef, useEffect, useCallback } from 'react'
import { useEditorTabSwap } from '../hooks/useEditorTabSwap'
import { useCreateBlockNote } from '@blocknote/react'
import { emptyImageUploadResult, isUnsupportedImageFormatError, uploadImageFile, type ImageImportError, type UploadImageFileResult } from '../hooks/useImageDrop'
import { RUNTIME_STYLE_NONCE } from '../lib/runtimeStyleNonce'
import type { DocumentStatus } from '../types'
import { useDiffMode, type CommitDiffRequest } from '../hooks/useDiffMode'
import { useEditorFocus } from '../hooks/useEditorFocus'
import { schema } from './editorSchemaModel'
import { resolvePendingRawExitContent, resolveRawModeContent } from './editorRawModeSync'
import { useRawModeWithFlush } from './useRawModeWithFlush'
import { handleRemoteRichEditorPaste } from './richEditorPaste'
import { useFilenameAutolinkGuard } from './useFilenameAutolinkGuard'
import { useRichEditorContentReadiness, useRichEditorSheetSwapState } from './useRichEditorSheetTransition'
import { installRichEditorMarkdownSerializer } from '../utils/richEditorMarkdown'
import { installRichEditorDispatchPerformanceProbe } from './richEditorDispatchPerformance'
import { RICH_EDITOR_BLOCKNOTE_PERFORMANCE_OPTIONS } from './richEditorBlockNoteOptions'
import { markStartupPhase } from '../lib/startupPerformance'
import type { Tab } from './Editor'
const RICH_EDITOR_BIDI_DOM_ATTRIBUTES = {
  blockContent: { dir: 'auto' },
  inlineContent: { dir: 'auto' },
}

export type ImageImportErrorHandler = (error: ImageImportError) => void

function useEditorModeExclusion({
  diffMode,
  rawMode,
  handleToggleDiff,
  handleToggleRaw,
  rawToggleRef,
  diffToggleRef,
}: {
  diffMode: boolean
  rawMode: boolean
  handleToggleDiff: () => void | Promise<void>
  handleToggleRaw: () => void
  rawToggleRef?: React.MutableRefObject<() => void>
  diffToggleRef?: React.MutableRefObject<() => void>
}) {
  const handleToggleDiffExclusive = useCallback(async () => {
    if (!diffMode && rawMode) handleToggleRaw()
    await handleToggleDiff()
  }, [diffMode, rawMode, handleToggleDiff, handleToggleRaw])

  const handleToggleRawExclusive = useCallback(() => {
    if (!rawMode && diffMode) handleToggleDiff()
    handleToggleRaw()
  }, [rawMode, diffMode, handleToggleDiff, handleToggleRaw])

  useEffect(() => {
    if (rawToggleRef) rawToggleRef.current = handleToggleRawExclusive
  }, [rawToggleRef, handleToggleRawExclusive])

  useEffect(() => {
    if (diffToggleRef) diffToggleRef.current = handleToggleDiffExclusive
  }, [diffToggleRef, handleToggleDiffExclusive])

  return { handleToggleDiffExclusive, handleToggleRawExclusive }
}

interface EditorSetupParams {
  tabs: Tab[]
  activeTabPath: string | null
  documentRootPath?: string
  onContentChange?: (path: string, content: string) => void
  onLoadDiff?: (path: string) => Promise<string>
  onLoadDiffAtCommit?: (path: string, commitHash: string) => Promise<string>
  pendingCommitDiffRequest?: CommitDiffRequest | null
  onPendingCommitDiffHandled?: (requestId: number) => void
  getDocumentStatus?: (path: string) => DocumentStatus
  rawToggleRef?: React.MutableRefObject<() => void>
  diffToggleRef?: React.MutableRefObject<() => void>
  onImageImportError?: ImageImportErrorHandler
}

function handleEditorImageUploadFailure(
  file: File,
  error: unknown,
  onImageImportError: ImageImportErrorHandler | undefined,
): UploadImageFileResult {
  if (!isUnsupportedImageFormatError(error)) throw error

  onImageImportError?.(error)
  return emptyImageUploadResult(file)
}

export function useEditorSetup(options: EditorSetupParams) {
  const {
    tabs,
    activeTabPath,
    documentRootPath,
    onContentChange,
    onLoadDiff,
    onLoadDiffAtCommit,
    pendingCommitDiffRequest,
    onPendingCommitDiffHandled,
    getDocumentStatus,
    rawToggleRef,
    diffToggleRef,
    onImageImportError,
  } = options
  const documentRootPathRef = useRef(documentRootPath)
  const activeTabPathRef = useRef(activeTabPath)
  const onImageImportErrorRef = useRef(onImageImportError)
  const flushPendingEditorChangeRef = useRef<(() => boolean) | null>(null)
  const sheetFlushRef = useRef<((path: string) => void) | null>(null)
  useEffect(() => {
    documentRootPathRef.current = documentRootPath
  }, [documentRootPath])
  useEffect(() => {
    activeTabPathRef.current = activeTabPath
  }, [activeTabPath])
  useEffect(() => {
    onImageImportErrorRef.current = onImageImportError
  }, [onImageImportError])

  const editor = useCreateBlockNote({
    ...RICH_EDITOR_BLOCKNOTE_PERFORMANCE_OPTIONS,
    schema,
    domAttributes: RICH_EDITOR_BIDI_DOM_ATTRIBUTES,
    uploadFile: async (file: File) => {
      try {
        return await uploadImageFile(file, documentRootPathRef.current)
      } catch (error) {
        return handleEditorImageUploadFailure(file, error, onImageImportErrorRef.current)
      }
    },
    pasteHandler: (context) => {
      const pastePath = activeTabPathRef.current
      return handleRemoteRichEditorPaste(context, {
        canApply: () => activeTabPathRef.current === pastePath,
        documentRootPath: documentRootPathRef.current,
        onImportResult: ({ failedCount, totalCount }) => {
          if (failedCount > 0) {
            onImageImportErrorRef.current?.({
              failedCount,
              kind: 'remote-download',
              totalCount,
            })
          }
        },
      })
    },
    tabBehavior: 'prefer-indent',
    _tiptapOptions: { injectNonce: RUNTIME_STYLE_NONCE },
    extensions: createDocumentEditorExtensions(),
  })
  installRichEditorMarkdownSerializer(editor)
  useEffect(() => {
    installRichEditorDispatchPerformanceProbe(editor, () => activeTabPathRef.current)
  }, [editor])
  useFilenameAutolinkGuard(editor)
  const activeTab = tabs.find((t) => t.entry.path === activeTabPath) ?? null
  const {
        rawMode,
        handleToggleRaw,
        rawLatestContentRef,
        pendingRawExitContent,
        setPendingRawExitContent,
        rawModeContentOverride,
      } = useRawModeWithFlush(
        editor,
        activeTabPath,
        activeTab?.content ?? null,
        onContentChange,
        documentRootPath,
        flushPendingEditorChangeRef,
        false,
      )
      const rawModeContent = resolveRawModeContent({
        activeTab,
        rawModeContentOverride,
      })

      useEffect(() => {
        setPendingRawExitContent((current) =>
          resolvePendingRawExitContent({
          activeTabPath,
          tabs,
          pendingRawExitContent: current,
          }),
        )
      }, [activeTabPath, setPendingRawExitContent, tabs])

      const { activeTabIsSheet, richEditorActiveTabPath, tabsForEditorSwap } = useRichEditorSheetSwapState({
        activeTab,
        activeTabPath,
        tabs,
        pendingRawExitContent,
      })

      const { editorContentPath, handleEditorChange, flushPendingEditorChange, editorMountedRef } = useEditorTabSwap({
        tabs: tabsForEditorSwap,
        activeTabPath: richEditorActiveTabPath,
        editor,
        onContentChange,
        rawMode,
        documentRootPath: documentRootPath,
      })
      const richEditorContentReady = useRichEditorContentReadiness({
        activeTab,
        activeTabIsSheet,
        editorContentPath,
      })
      useEffect(() => {
        if (richEditorContentReady) markStartupPhase('editor_interactive')
      }, [richEditorContentReady])
      useEffect(() => {
        flushPendingEditorChangeRef.current = flushPendingEditorChange
        return () => {
          if (flushPendingEditorChangeRef.current === flushPendingEditorChange) {
            flushPendingEditorChangeRef.current = null
          }
        }
      }, [flushPendingEditorChange])
      useEditorFocus(editor, editorMountedRef)

      const { diffMode, diffContent, diffLoading, handleToggleDiff, handleViewCommitDiff } = useDiffMode({
        activeTabPath,
        onLoadDiff,
        onLoadDiffAtCommit,
        pendingCommitDiffRequest,
        onPendingCommitDiffHandled,
      })

      const { handleToggleDiffExclusive, handleToggleRawExclusive } = useEditorModeExclusion({
        diffMode,
        rawMode,
        handleToggleDiff,
        handleToggleRaw,
        rawToggleRef,
        diffToggleRef,
      })

      const isLoadingNewTab = activeTabPath !== null && !activeTab
      const activeStatus = activeTab ? (getDocumentStatus?.(activeTab.entry.path) ?? 'clean') : 'clean'
      const showDiffToggle = !!(activeTab && (diffMode || activeStatus === 'modified'))

      return {
        editor,
        activeTab,
        rawLatestContentRef,
        rawModeContent,
        rawMode,
        diffMode,
        diffContent,
        diffLoading,
        handleToggleDiffExclusive,
        handleToggleRawExclusive,
        handleEditorChange,
        flushPendingEditorChange,
        handleViewCommitDiff,
        isLoadingNewTab,
        activeStatus,
        showDiffToggle,
        sheetFlushRef,
        richEditorContentReady,
      }
    }
