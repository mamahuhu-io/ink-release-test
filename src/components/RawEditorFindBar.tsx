import { useMemo } from 'react'
import { EditorView } from '@codemirror/view'
import { EditorFindBar } from './EditorFindBar'
import type { EditorFindAdapter } from './editorFindAdapter'
import type { RawEditorFindBarProps } from './rawEditorFindTypes'
import { setRawFindHighlights } from './rawEditorFindHighlights'
import { findEditorMatches, buildEditorFindReplacementChanges } from '../utils/editorFind'

export type { RawEditorFindRequest } from './rawEditorFindTypes'

export function RawEditorFindBar(props: RawEditorFindBarProps) {
  const { doc, viewRef } = props
  const adapter = useMemo<EditorFindAdapter>(() => ({
    find: (query, options) => findEditorMatches(doc, query, options),
    highlight: (matches, activeIndex) => {
      viewRef.current?.dispatch({ effects: setRawFindHighlights.of({ matches, activeIndex }) })
    },
    select: match => {
      viewRef.current?.dispatch({
        selection: { anchor: match.from, head: match.to },
        effects: EditorView.scrollIntoView(match.from, { y: 'center' }),
      })
    },
    focus: () => viewRef.current?.focus(),
    replace: (matches, query, replacement, options, all) => {
      const view = viewRef.current
      if (!view) return
      const changes = buildEditorFindReplacementChanges(matches, query, replacement, options)
      if (all) view.dispatch({ changes })
      else {
        const change = changes[0]
        if (!change) return
        view.dispatch({ changes: change, selection: { anchor: change.from, head: change.from + change.insert.length },
          effects: EditorView.scrollIntoView(change.from, { y: 'center' }) })
      }
      view.focus()
    },
  }), [doc, viewRef])
  return <EditorFindBar {...props} adapter={adapter} sourceMode />
}
