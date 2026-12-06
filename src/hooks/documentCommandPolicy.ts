import excludedCommands from '../shared/documentExcludedCommands.json'

const excluded = new Set(excludedCommands)
const knowledgePrefixes = ['list-', 'filter-', 'move-view-', 'create-document-', 'create-note-']

export function isDocumentCommand(id: string): boolean {
  if (id === "create-document-current-folder" || id === 'new-ai-chat') return true
  return !excluded.has(id)
    && !id.startsWith('new-')
    && !knowledgePrefixes.some(prefix => id.startsWith(prefix))
}
