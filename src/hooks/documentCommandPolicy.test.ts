import { expect, it } from 'vitest'
import { isDocumentCommand } from './documentCommandPolicy'

it('removes knowledge organization, templates and content mutation shortcuts', () => {
  for (const id of ['file-new-type', "document-archive", "document-toggle-organized", 'vault-repair', 'create-type', 'create-sheet', 'toggle-backlinks', 'go-inbox', 'create-note-person']) {
    expect(isDocumentCommand(id), id).toBe(false)
  }
})

it('keeps editing, Git and AI commands', () => {
  for (const id of ['file-save', "create-document", 'git-commit-push', 'git-pull', 'toggle-ai-panel', 'set-default-ai-agent-codex']) {
    expect(isDocumentCommand(id), id).toBe(true)
  }
})


it.each(['file-new-note', 'create-note', 'save-note', 'note-delete'])('rejects legacy document command identifiers: %s', (id) => {
  expect(isDocumentCommand(id)).toBe(false)
})

it.each(['archive-document', 'document-archive', 'set-document-icon', 'customize-document-list-columns'])('keeps retained metadata actions excluded after renaming: %s', (id) => {
  expect(isDocumentCommand(id)).toBe(false)
})
