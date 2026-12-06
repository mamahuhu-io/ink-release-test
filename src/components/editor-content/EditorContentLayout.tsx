import type React from 'react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { editorTabScrollPositions } from '../../hooks/editorTabSwapShared'
import type { CodeMirrorScrollPositions } from '../../hooks/useCodeMirror'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../../lib/i18n'
import { useEditorFocusScope } from '../../hooks/editorFocusOwnership'
import { dispatchEditorFindAvailability } from '../../utils/editorFindEvents'
import { DiffView } from '../DiffView'
import { DocumentEditorToolbar } from '../document-chrome/DocumentEditorToolbar'
import { Button } from '../ui/button'
import { HtmlFilePreview } from '../HtmlFilePreview'
import { ConflictDocumentBanner } from '../ConflictDocumentBanner'
import { RichEditorFindBar } from '../RichEditorFindBar'
import { RawEditorView, type RawEditorViewProps } from '../RawEditorView'
import { SingleEditorView } from '../SingleEditorView'
import type { useEditorContentModel } from './useEditorContentModel'

type EditorContentModel = ReturnType<typeof useEditorContentModel>

// Keep window-local reading state through LazyEditor's temporary loading fallback.
const sourceTabScrollPositions: CodeMirrorScrollPositions = new Map()

const LazySheetEditor = lazy(() => import('../SheetEditor').then((module) => ({ default: module.SheetEditor })))

function SheetEditorLoading({ locale = 'en' }: { locale?: AppLocale }) {
  return (
    <div
      className="flex flex-1 items-center justify-center px-6 py-5 text-sm text-muted-foreground"
      data-testid="sheet-editor-loading"
    >
      {translate(locale, 'editor.sheet.loading')}
    </div>
  )
}

function DiffModeView({
  diffContent,
  locale = 'en',
  onToggleDiff,
}: {
  diffContent: string | null
  locale?: AppLocale
  onToggleDiff: () => void
}) {
  const label = translate(locale, 'editor.toolbar.rawReturn')

  return (
    <div className="flex-1 overflow-auto">
      <Button
        type="button"
        className="flex items-center gap-1.5 px-4 py-2 text-xs text-primary bg-muted border-b border-border cursor-pointer hover:bg-accent transition-colors w-full border-t-0 border-l-0 border-r-0"
        onClick={onToggleDiff}
        title={label}
      >
        <span style={{ fontSize: 14, lineHeight: 1 }}>&larr;</span>
        {label}
      </Button>
      <DiffView diff={diffContent ?? ''} />
    </div>
  )
}

function reportRawImageImportResult(
  { failedCount, totalCount }: Parameters<NonNullable<RawEditorViewProps['onImageImportResult']>>[0],
  onImageImportError: EditorContentModel['onImageImportError'],
) {
  if (failedCount > 0) {
    onImageImportError?.({ failedCount, kind: 'remote-download', totalCount })
  }
}

function rawEditorCallbacks({
  onRawContentChange,
  onImageImportError,
  onSave,
}: Pick<EditorContentModel, 'onRawContentChange' | 'onImageImportError' | 'onSave'>) {
  return {
    onContentChange: onRawContentChange ?? (() => {}),
    onImageImportResult: (result: Parameters<NonNullable<RawEditorViewProps['onImageImportResult']>>[0]) =>
      reportRawImageImportResult(result, onImageImportError),
    onSave: onSave ?? (() => {}),
  }
}

type RawModeEditorOptions = Pick<
  EditorContentModel,
  | 'activeTab'
  | 'entries'
  | 'findRequest'
  | 'onImageImportError'
  | 'onRawContentChange'
  | 'onSave'
  | 'rawLatestContentRef'
  | 'rawModeContent'
  | 'documentRootPath'
> & {
  rawMode: boolean
  locale?: AppLocale
  scrollPositions: React.RefObject<CodeMirrorScrollPositions>
}

function RawModeEditorSection(options: RawModeEditorOptions) {
  const {
    activeTab,
    entries,
    findRequest,
    rawMode,
    rawModeContent,
    onRawContentChange,
    onImageImportError,
    onSave,
    rawLatestContentRef,
    documentRootPath,
    locale,
  } = options
  if (!rawMode || !activeTab) return null
  const callbacks = rawEditorCallbacks({ onRawContentChange, onImageImportError, onSave })

  return (
    <EditorFindScope className="editor-scroll-area">
      <RawEditorView
        key={activeTab.entry.path}
        scrollPositions={options.scrollPositions}
        content={rawModeContent ?? activeTab.content}
        path={activeTab.entry.path}
        entries={entries}
        sourceEntry={activeTab.entry}
        findRequest={findRequest}
        onContentChange={callbacks.onContentChange}
        onImageImportResult={callbacks.onImageImportResult}
        onSave={callbacks.onSave}
        latestContentRef={rawLatestContentRef}
        documentRootPath={documentRootPath}
        locale={locale}
      />
    </EditorFindScope>
  )
}

function EditorChrome(
  options: Pick<
    EditorContentModel,
    | 'path'
    | 'isConflicted'
    | 'onKeepMine'
    | 'onKeepTheirs'
    | 'diffMode'
    | 'diffContent'
    | 'onToggleDiff'
    | 'locale'
  >,
) {
  const {
    path,
    isConflicted,
    onKeepMine,
    onKeepTheirs,
    diffMode,
    diffContent,
    onToggleDiff,
    locale,
  } = options
  return (
    <>
      {isConflicted && (
        <ConflictDocumentBanner
          onKeepMine={() => onKeepMine?.(path)}
          onKeepTheirs={() => onKeepTheirs?.(path)}
          locale={locale}
        />
      )}
      {diffMode && <DiffModeView diffContent={diffContent} locale={locale} onToggleDiff={onToggleDiff} />}
    </>
  )
}

type EditorCanvasProps = { scrollPositions: React.RefObject<Map<string, number>> } & Pick<
  EditorContentModel,
  | 'findRequest'
  | 'onToggleRaw'
  | 'showEditor'
  | 'isHtmlPreview'
  | 'isSheet'
  | 'richEditorContentReady'
  | 'cssVars'
  | 'editor'
  | 'activeTab'
  | 'entries'
  | 'onNavigateWikilink'
  | 'onEditorChange'
  | 'onRawContentChange'
  | 'sheetFlushRef'
  | 'isDeletedPreview'
  | 'documentRootPath'
  | 'locale'
  | 'onImageImportError'
>

function EditorCanvas(props: EditorCanvasProps) {
  if (!props.showEditor) return null
  if (props.isHtmlPreview && props.activeTab) {
    return (
      <HtmlFilePreview
        content={props.activeTab.content}
        path={props.activeTab.entry.path}
        title={props.activeTab.entry.title}
        documentRootPath={props.documentRootPath ?? ''}
      />
    )
  }
  return <StandardEditorCanvas {...props} />
}

function StandardEditorCanvas(options: EditorCanvasProps) {
  const {
    isSheet,
    richEditorContentReady,
    cssVars,
    editor,
    activeTab,
    entries,
    onNavigateWikilink,
    onEditorChange,
    onRawContentChange,
    sheetFlushRef,
    isDeletedPreview,
    documentRootPath,
    locale,
    onImageImportError,
  } = options
  if (!isSheet && !richEditorContentReady) return null

  if (isSheet && activeTab) {
    return (
      <EditorFindScope className="editor-scroll-area editor-scroll-area--sheet" style={cssVars as React.CSSProperties}>
        <Suspense fallback={<SheetEditorLoading locale={locale} />}>
          <LazySheetEditor
            key={activeTab.entry.path}
            content={activeTab.content}
            entries={entries}
            flushContentRef={sheetFlushRef}
            locale={locale}
            path={activeTab.entry.path}
            onContentChange={onRawContentChange ?? (() => {})}
            onNavigateWikilink={onNavigateWikilink}
            sourceEntry={activeTab.entry}
            documentRootPath={documentRootPath}
          />
        </Suspense>
      </EditorFindScope>
    )
  }

  return (
    <EditorFindScope className="editor-scroll-area" style={cssVars as React.CSSProperties} scrollPositions={options.scrollPositions} scrollPath={activeTab?.entry.path}>
      {activeTab && <RichEditorFindBar key={activeTab.entry.path} editor={editor}
        path={activeTab.entry.path} request={options.findRequest} locale={locale} onReplaceInSource={options.onToggleRaw} />}
      <div className="editor-content-wrapper" data-document-pdf-export-root="true">
        <SingleEditorView
          currentContent={activeTab?.content ?? ''}
          editor={editor}
          entries={entries}
          onNavigateWikilink={onNavigateWikilink}
          onChange={onEditorChange}
          onImageImportError={onImageImportError}
          sourceEntry={activeTab?.entry ?? null}
          documentRootPath={documentRootPath}
          editable={!isDeletedPreview}
          locale={locale}
        />
      </div>
    </EditorFindScope>
  )
}

function EditorFindScope({
  children,
  className,
  style,
  scrollPositions,
  scrollPath,
}: {
  scrollPositions?: React.RefObject<Map<string, number>>
  scrollPath?: string
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  const scopeRef = useRef<HTMLDivElement | null>(null)
  const restoringScroll = useRef(false)
  useEditorFocusScope(scopeRef)
  useLayoutEffect(() => {
    const element = scopeRef.current
    if (!element || !scrollPositions || !scrollPath) return
    const top = scrollPositions.current.get(scrollPath) ?? 0
    restoringScroll.current = true
    element.scrollTop = top
    const frame = requestAnimationFrame(() => {
      element.scrollTop = top
      restoringScroll.current = false
    })
    return () => { cancelAnimationFrame(frame) }
  }, [scrollPositions, scrollPath])
  const syncAvailability = useCallback(() => {
    const activeElement = document.activeElement
    const enabled = activeElement instanceof Node && scopeRef.current?.contains(activeElement) === true
    dispatchEditorFindAvailability(enabled)
  }, [])

  useEffect(() => () => dispatchEditorFindAvailability(false), [])

  return (
    <div
      ref={scopeRef}
      onScroll={event => { if (!restoringScroll.current && scrollPositions && scrollPath) scrollPositions.current.set(scrollPath, event.currentTarget.scrollTop) }}
      className={className}
      data-editor-find-scope="true"
      onFocusCapture={() => dispatchEditorFindAvailability(true)}
      onBlurCapture={() => requestAnimationFrame(syncAvailability)}
      style={style}
    >
      {children}
    </div>
  )
}

export function EditorContentLayout(model: EditorContentModel) {
  const positions = useRef(editorTabScrollPositions)
  const sourcePositions = useRef(sourceTabScrollPositions)
  const { activeTab, isDocumentContentLoading, isHtmlPreview, isSheet, documentWidth, effectiveRawMode } = model
  const rootClassName = cn(
    'flex flex-1 flex-col min-w-0 min-h-0',
    isHtmlPreview || isSheet || documentWidth === 'wide' ? 'editor-content-width--wide' : 'editor-content-width--normal',
  )
  return (
    <div className={rootClassName}>
      <DocumentEditorToolbar model={model} />
      {activeTab && !isDocumentContentLoading && (
        <>
          <EditorChrome {...model} />
          <RawModeEditorSection {...model} scrollPositions={sourcePositions} rawMode={effectiveRawMode} />
          <EditorCanvas {...model} scrollPositions={positions} />
        </>
      )}
    </div>
  )
}
