import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import type { AppLocale } from '../lib/i18n'
import { EditorFindBar } from './EditorFindBar'
import type { EditorFindAdapter } from './editorFindAdapter'
import type { RawEditorFindRequest } from './rawEditorFindTypes'
import { activeRichEditorView, isComposingKeyboardEvent } from './richEditorKeyboard'
import { findRichEditorMatches } from './richEditorFindModel'
import { richFindKey } from './richEditorFindExtension'
import { revealCollapsedBlockForFind } from './inkCollapsedSections'
import { trackEvent } from '../lib/telemetry'

type RichEditor = ReturnType<typeof useCreateBlockNote>

function useRichFindAdapter(editor: RichEditor, onReplace: () => void) {
  const restoreFold = useRef<(() => void) | null>(null)
  const subscribe = useCallback((listener: () => void) => editor.onChange(listener), [editor])
  const snapshot = useCallback(() => activeRichEditorView(editor)?.state.doc, [editor])
  const doc = useSyncExternalStore(subscribe, snapshot)
  const restore = useCallback(() => {
    restoreFold.current?.()
    restoreFold.current = null
  }, [])
  useEffect(() => restore, [restore])

  const adapter = useMemo<EditorFindAdapter>(() => {
    const view = activeRichEditorView(editor)
    return ({
    find: (query, options) => doc ? findRichEditorMatches(doc, query, options) : { matches: [], error: null },
    highlight: (matches, activeIndex) => {
      if (!view || view.isDestroyed) return
      view.dispatch(view.state.tr.setMeta(richFindKey, { matches, activeIndex }).setMeta('addToHistory', false))
    },
    select: match => {
      if (!view || view.isDestroyed) return
      restore()
      const resolved = view.state.doc.resolve(match.from)
      for (let depth = resolved.depth; depth > 0; depth -= 1) {
        const id: unknown = resolved.node(depth).attrs.id
        if (typeof id !== 'string') continue
        restoreFold.current = revealCollapsedBlockForFind(editor, id)
        break
      }
      requestAnimationFrame(() => {
        if (view.isDestroyed) return
        view.dom.querySelector('.ink-find-match-current')?.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
    },
    focus: () => { if (view && !view.isDestroyed && view.dom.isConnected) view.focus() },
    replace: onReplace,
    })
  }, [doc, editor, onReplace, restore])
  return { adapter, restore }
}

type RichFindProps = {
  editor: RichEditor
  path: string
  request?: RawEditorFindRequest | null
  locale?: AppLocale
  onReplaceInSource: () => void
}

export function RichEditorFindBar(props: RichFindProps) {
  const [closedId, setClosedId] = useState<number | null>(null)
  const { request, path } = props
  if (!request || request.path !== path || request.session?.read().open === false || closedId === request.id) return null
  return <RichFindSurface {...props} onClose={() => setClosedId(request.id)} />
}

function RichFindSurface({ editor, path, request, locale, onReplaceInSource, onClose }: RichFindProps & { onClose: () => void }) {
  const replace = useCallback(() => {
    request?.session?.update({ replace: true })
    trackEvent('note_find_source_replace_opened', { source: 'find_bar' })
    onReplaceInSource()
  }, [onReplaceInSource, request])
  const { adapter, restore } = useRichFindAdapter(editor, replace)
  const close = useCallback(() => {
    request?.session?.update({ open: false })
    restore()
    onClose()
  }, [restore, onClose, request])
  useEffect(() => {
    const view = activeRichEditorView(editor)
    if (!view) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isComposingKeyboardEvent(event, view)) return
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    view.dom.addEventListener('keydown', handleEscape, true)
    return () => view.dom.removeEventListener('keydown', handleEscape, true)
  }, [editor, close])
  return <EditorFindBar adapter={adapter} path={path} request={request} locale={locale}
    open={true} onClose={close} replaceOpen={false} onReplaceOpenChange={replace} />
}
