import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEditor, getSingleEditorViewTestState, makeEntry } from './SingleEditorView.testUtils'
import { SingleEditorView } from './SingleEditorView'

const state = getSingleEditorViewTestState()

describe('document editor suggestion policy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.capturedSuggestionProps = {}
  })

  it.each(['[[', '@'])('does not expose the knowledge creation trigger %s', trigger => {
    const editor = createEditor()
    const navigate = vi.fn()
    render(<SingleEditorView editor={editor as never} entries={[makeEntry()]}
      onNavigateWikilink={navigate} sourceEntry={makeEntry()} documentRootPath="/vault" />)
    expect(Reflect.get(state.capturedSuggestionProps, trigger)).toBeUndefined()
    expect(state.capturedSuggestionProps['/']).toBeDefined()
    expect(state.capturedSuggestionProps[':']).toBeDefined()
    expect(editor.insertInlineContent).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })
})
