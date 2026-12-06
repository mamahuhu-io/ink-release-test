import { describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { rawFindHighlights, setRawFindHighlights } from './rawEditorFindHighlights'

describe('source search highlights', () => {
  it('decorates every result, distinguishes the current result and leaves the document unchanged', () => {
    const initial = EditorState.create({ doc: 'Alpha beta Alpha', extensions: [rawFindHighlights] })
    const state = initial.update({ effects: setRawFindHighlights.of({
      matches: [{ from: 0, to: 5, text: 'Alpha' }, { from: 11, to: 16, text: 'Alpha' }], activeIndex: 1,
    }) }).state
    const ranges: string[] = []
    state.field(rawFindHighlights).between(0, state.doc.length, (_from, _to, mark) => { ranges.push(mark.spec.class) })
    expect(ranges).toEqual(['ink-find-match', 'ink-find-match ink-find-match-current'])
    expect(state.doc.toString()).toBe(initial.doc.toString())
    expect(state.selection.eq(initial.selection)).toBe(true)
    const cleared = state.update({ effects: setRawFindHighlights.of({ matches: [], activeIndex: 0 }) }).state
    expect(cleared.field(rawFindHighlights).size).toBe(0)
  })
})
