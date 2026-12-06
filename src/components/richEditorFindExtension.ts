import { createExtension } from '@blocknote/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { FindHighlights } from './rawEditorFindHighlights'
import { findMatchClass } from './rawEditorFindHighlights'

export const richFindKey = new PluginKey<DecorationSet>('inkCurrentDocumentFind')

export const createRichEditorFindExtension = createExtension(() => ({
  key: 'inkCurrentDocumentFind',
  prosemirrorPlugins: [new Plugin<DecorationSet>({
    key: richFindKey,
    state: {
      init: () => DecorationSet.empty,
      apply(transaction, decorations) {
        const highlights: FindHighlights | undefined = transaction.getMeta(richFindKey)
        if (!highlights) return decorations.map(transaction.mapping, transaction.doc)
        return DecorationSet.create(transaction.doc, highlights.matches.map((match, index) => (
          Decoration.inline(match.from, match.to, { class: findMatchClass(index, highlights.activeIndex) })
        )))
      },
    },
    props: { decorations: state => richFindKey.getState(state) ?? DecorationSet.empty },
  })],
}))
