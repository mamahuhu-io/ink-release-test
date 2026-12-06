import { DocumentEditorMenuBridge, type DocumentEditorMenuProps } from './document-chrome/DocumentEditorMenuBridge'
import { documentDirectory } from '../utils/documentDirectory'
import { createDocumentEditorExtensions } from './richEditorExtensions'
import { RUNTIME_STYLE_NONCE } from '../lib/runtimeStyleNonce'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCreateBlockNote } from '@blocknote/react'
import { Button } from './ui/button'
import { schema } from './editorSchemaModel'
import { SingleEditorView } from './SingleEditorView'
import { RawEditorView } from './RawEditorView'
import { RICH_EDITOR_BLOCKNOTE_PERFORMANCE_OPTIONS } from './richEditorBlockNoteOptions'
import { installRichEditorMarkdownSerializer, preProcessRichEditorMarkdown, injectRichEditorMarkdownBlocks, serializeRichEditorDocumentToMarkdown, type RichEditorMarkdownSerializer } from '../utils/richEditorMarkdown'
import { extractEditorBody } from '../hooks/editorTabContent'
import type { OpenDocument } from '../models/openDocument'
import type { DraftWorkspace } from '../hooks/useDraftWorkspace'
import { translate, type AppLocale } from '../lib/i18n'
import type { FileEntry } from '../types'
import './Editor.css'
import './EditorTheme.css'

export function DraftEditor({ document, workspace, active, locale, entries, report, onNavigateWikilink, controls }: {
  document: OpenDocument; workspace: DraftWorkspace; active: boolean; locale: AppLocale; entries: FileEntry[]; report: (error: unknown) => void; onNavigateWikilink: (target: string) => void; controls?: DocumentEditorMenuProps & { rawToggleRef?: React.MutableRefObject<() => void> }
}) {
  const { rawToggleRef, editorMenuCommandRef, onEditorMenuStateChange } = controls ?? {}
  const { edit, registerSerializer, save, upload } = workspace
  const source = useRef(document.content)
  const location = useRef<{ filePath?: string; documentRootPath?: string }>({})
  useLayoutEffect(() => {
    source.current = document.content
    location.current = document.kind === 'file' ? { filePath: document.entry.path, documentRootPath: documentDirectory(document.entry.path) } : {}
  }, [document])
  const rawLatest = useRef<string | null>(null)
  const [raw, setRaw] = useState(false)
  const rawRef = useRef(raw)
  useLayoutEffect(() => { rawRef.current = raw }, [raw])
  const scrollRef = useRef<HTMLDivElement>(null)
  const ready = useRef(false)
  const serializedBlocks = useRef<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const editor = useCreateBlockNote({ ...RICH_EDITOR_BLOCKNOTE_PERFORMANCE_OPTIONS, schema, extensions: createDocumentEditorExtensions(), tabBehavior: 'prefer-indent', _tiptapOptions: { injectNonce: RUNTIME_STYLE_NONCE },
    uploadFile: file => upload(document.id, file) })
  installRichEditorMarkdownSerializer(editor)
  const serialize = useCallback(() => {
    if (rawRef.current) return rawLatest.current ?? source.current
    if (!ready.current) return source.current
    const blocks = JSON.stringify(editor.document)
    if (blocks === serializedBlocks.current) return source.current
    source.current = serializeRichEditorDocumentToMarkdown({ editor: editor as unknown as RichEditorMarkdownSerializer, tabContent: source.current, filePath: location.current.filePath })
    serializedBlocks.current = blocks
    return source.current
  }, [editor])
  useEffect(() => registerSerializer(document.id, serialize), [document.id, registerSerializer, serialize])

  useEffect(() => {
    if (raw) return
    let cancelled = false
    ready.current = false
    serializedBlocks.current = null
    void Promise.resolve().then(() => editor.tryParseMarkdownToBlocks(preProcessRichEditorMarkdown(extractEditorBody(source.current), location.current.documentRootPath, location.current.filePath))).then(blocks => {
      if (cancelled) return
      editor.replaceBlocks(editor.document, injectRichEditorMarkdownBlocks(blocks) as typeof blocks)
      serializedBlocks.current = JSON.stringify(editor.document)
      ready.current = true
      setLoaded(true)
    }).catch(report)
    return () => { cancelled = true }
  }, [editor, raw, report])

  const change = useCallback(() => {
    if (!ready.current || rawRef.current) return
    source.current = serialize()
    edit(document.id, source.current)
  }, [document.id, serialize, edit])
  const toggle = useCallback(() => {
    source.current = serialize()
    edit(document.id, source.current)
    rawLatest.current = source.current
    setLoaded(false)
    setRaw(value => !value)
  }, [serialize, edit, document.id])
  useEffect(() => {
    if (!active || !rawToggleRef) return
    const previous = rawToggleRef.current
    rawToggleRef.current = toggle
    return () => { if (rawToggleRef.current === toggle) rawToggleRef.current = previous }
  }, [active, rawToggleRef, toggle])
  useEffect(() => {
    if (!active || !loaded || raw) return
    const scroll = scrollRef.current
    const top = scroll?.scrollTop ?? 0
    editor.focus()
    if (scroll) scroll.scrollTop = top
  }, [active, loaded, raw, editor])

  return <section inert={workspace.closingIds.includes(document.id)} hidden={!active} style={{ display: active ? 'flex' : 'none' }} className="editor min-h-0 flex-1 flex-col" data-testid={`draft-editor-${document.id}`}>
    {active && <DocumentEditorMenuBridge editor={editor} locale={locale} editorMenuCommandRef={editorMenuCommandRef} onEditorMenuStateChange={onEditorMenuStateChange}
      state={{ rich: loaded && !raw, source: raw, sourceAvailable: loaded || raw, renameAvailable: document.kind === 'file', outline: false, outlineAvailable: false, diff: false, exportAvailable: false }} />}
    <div className="flex items-center justify-between border-b px-4 py-2 text-xs text-muted-foreground">
      <span role="status" title={document.kind === 'file' ? document.entry.path : undefined}>{document.kind === 'file' ? document.entry.path : translate(locale, 'document.unsaved')}</span>
      <Button size="sm" variant="ghost" disabled={workspace.savingIds.includes(document.id)} onClick={() => { void save(document.id).catch(report) }}>{translate(locale, 'common.save')}</Button>
      <Button size="sm" variant="ghost" onClick={toggle} aria-label={translate(locale, raw ? 'editor.toolbar.rawReturn' : 'editor.toolbar.rawOpen')}>
        {translate(locale, raw ? 'editor.toolbar.rawReturn' : 'document.mode.source')}
      </Button>
    </div>
    {raw ? <RawEditorView path="" content={document.content} entries={entries} locale={locale} latestContentRef={rawLatest}
      onContentChange={(_, content) => { source.current = content; edit(document.id, content) }}
      onSave={() => { void save(document.id).catch(report) }} />
      : <div ref={scrollRef} className="editor__content min-h-0 flex-1 overflow-auto"><SingleEditorView editor={editor} currentContent={document.content}
        entries={entries} locale={locale} editable={active && loaded} onNavigateWikilink={onNavigateWikilink} onChange={change} /></div>}
  </section>
}
