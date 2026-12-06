import type { DocumentReference } from './ai-context'

export const OPEN_AI_CHAT_EVENT = 'ink:open-ai-chat'
export const AI_PROMPT_QUEUED_EVENT = 'ink:ai-prompt-queued'
export const NEW_AI_CHAT_EVENT = 'ink:new-ai-chat'
export const AI_WORKSPACE_DOCK_REQUESTED_EVENT = 'ink:ai-workspace-dock-requested'
export const AI_WORKSPACE_OPEN_DOCUMENT_REQUESTED_EVENT = "ink:ai-workspace-open-document-requested"
export const AI_WORKSPACE_FILE_CREATED_EVENT = 'ink:ai-workspace-file-created'
export const AI_WORKSPACE_FILE_MODIFIED_EVENT = 'ink:ai-workspace-file-modified'
export const AI_WORKSPACE_DOCUMENT_FILES_CHANGED_EVENT = 'ink:ai-workspace-document-files-changed'

export interface QueuedAiPrompt {
  id: number
  text: string
  references: DocumentReference[]
  targetId?: string
}

let nextQueuedPromptId = 1
let pendingPrompt: QueuedAiPrompt | null = null

export function queueAiPrompt(
  text: string,
  references: DocumentReference[],
  targetId?: string,
): QueuedAiPrompt {
  const queuedPrompt = {
    id: nextQueuedPromptId++,
    text,
    references,
    targetId,
  }
  pendingPrompt = queuedPrompt
  window.dispatchEvent(new Event(AI_PROMPT_QUEUED_EVENT))
  return queuedPrompt
}

export function takeQueuedAiPrompt(): QueuedAiPrompt | null {
  const queuedPrompt = pendingPrompt
  pendingPrompt = null
  return queuedPrompt
}

export function requestOpenAiChat() {
  window.dispatchEvent(new Event(OPEN_AI_CHAT_EVENT))
}

export function requestNewAiChat() {
  requestOpenAiChat()
  window.setTimeout(() => window.dispatchEvent(new Event(NEW_AI_CHAT_EVENT)), 0)
}

export function requestDockAiWorkspace() {
  window.dispatchEvent(new Event(AI_WORKSPACE_DOCK_REQUESTED_EVENT))
}
