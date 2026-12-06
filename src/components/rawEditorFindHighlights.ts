import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import type { EditorFindMatch } from '../utils/editorFind'

export interface FindHighlights {
  matches: readonly EditorFindMatch[]
  activeIndex: number
}

export function findMatchClass(index: number, activeIndex: number): string {
  return index === activeIndex ? 'ink-find-match ink-find-match-current' : 'ink-find-match'
}

export const setRawFindHighlights = StateEffect.define<FindHighlights>()
export const rawFindHighlights = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setRawFindHighlights)) {
        return Decoration.set(effect.value.matches.map((match, index) => (
          Decoration.mark({ class: findMatchClass(index, effect.value.activeIndex) }).range(match.from, match.to)
        )), true)
      }
    }
    return decorations.map(transaction.changes)
  },
  provide: field => EditorView.decorations.from(field),
})
