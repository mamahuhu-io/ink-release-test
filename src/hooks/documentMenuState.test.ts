import { describe, expect, it } from 'vitest'
import { buildDocumentMenuState, type DocumentMenuContext } from './documentMenuState'
const context: DocumentMenuContext = { sidebar: true, history: false, ai: false, aiEnabled: false, gitEnabled: true, isGit: false, canGoBack: false, canGoForward: false }
describe('document menu availability', () => {
  it('disables document and optional capabilities when unavailable', () => {
    const state = buildDocumentMenuState('en', false, context)
    for (const id of ['file-save-as', 'file-close-tab', 'format-bold', 'view-toggle-ai-chat', 'git-pull']) expect(Reflect.get(state.enabled, id)).toBe(false)
    expect(state.enabled['git-initialize']).toBe(true)
    expect(state.checked['view-toggle-sidebar']).toBe(true)
  })
  it('keeps binary previews out of text saves and Markdown rename', () => {
    const state = buildDocumentMenuState('en', true, { ...context, editor: { rich: false, source: false, sourceAvailable: false, outline: false, outlineAvailable: false, diff: false, exportAvailable: false } })
    expect(state.enabled['file-save-as']).toBe(false)
    expect(state.enabled['file-rename']).toBe(false)
    expect(state.enabled['file-close-tab']).toBe(true)
  })
  it('keeps source documents out of rich formatting and outline actions', () => {
    const state = buildDocumentMenuState('en', true, { ...context, editor: { rich: false, source: true, sourceAvailable: true, outline: false, outlineAvailable: false, diff: false, exportAvailable: true } })
    expect(state.enabled['format-bold']).toBe(false)
    expect(state.enabled['view-toggle-table-of-contents']).toBe(false)
    expect(state.checked['edit-toggle-raw-editor']).toBe(true)
    expect(state.enabled['file-save-as']).toBe(true)
  })
  it('distinguishes absent context from a context without a text editor', () => {
    const absent = buildDocumentMenuState('en', true, undefined)
    const withoutEditor = buildDocumentMenuState('en', true, context)
    for (const id of ['file-save', 'file-save-as']) {
      expect(Reflect.get(absent.enabled, id)).toBe(true)
      expect(Reflect.get(withoutEditor.enabled, id)).toBe(false)
    }
    expect(withoutEditor.enabled['file-close-tab']).toBe(true)
  })
  it('keeps Git and AI capabilities independent of editor availability', () => {
    const state = buildDocumentMenuState('en', false, {
      ...context, isGit: true, aiEnabled: true, ai: true, history: true,
      canGoBack: true, canGoForward: true,
    })
    for (const id of ['git-pull', 'git-commit-push', 'ai-install-mcp', 'view-go-back', 'view-go-forward']) {
      expect(Reflect.get(state.enabled, id)).toBe(true)
    }
    expect(state.enabled['edit-toggle-diff']).toBe(false)
    expect(state.enabled['view-toggle-document-history']).toBe(false)
    expect(state.enabled['git-initialize']).toBe(false)
    expect(state.checked['view-toggle-document-history']).toBe(true)
    expect(state.checked['view-toggle-ai-chat']).toBe(true)
    expect(state.checked['edit-toggle-raw-editor']).toBe(false)
  })

})

it('uses the document history command contract without a Properties route', () => {
  const state = buildDocumentMenuState('en', true, { ...context, isGit: true, history: true })
  expect(state.enabled['view-toggle-document-history']).toBe(true)
  expect(state.checked['view-toggle-document-history']).toBe(true)
  expect(state.enabled).not.toHaveProperty('view-toggle-properties')
})

it('enables pathless buffer controls without enabling real-file or Git document actions', () => {
  const state = buildDocumentMenuState('en', false, { ...context, hasBuffer: true, isGit: true, editor: { rich: true, source: false, sourceAvailable: true, outline: false, outlineAvailable: false, diff: false, exportAvailable: false } })
  for (const id of ['file-save', 'file-save-as', 'file-close-tab', 'edit-toggle-raw-editor', 'format-bold']) expect(Reflect.get(state.enabled, id)).toBe(true)
  for (const id of ['file-reveal', 'file-copy-path', 'file-rename', 'document-delete', 'document-open-in-new-window', 'edit-toggle-diff', 'view-toggle-document-history']) expect(Reflect.get(state.enabled, id)).toBe(false)
})
