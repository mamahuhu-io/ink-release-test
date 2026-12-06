import type { OpenDocument } from '../models/openDocument'

export type DraftCloseChoice = 'save' | 'discard' | 'cancel'
export interface DraftCloseOperations {
  capture: (id: string) => OpenDocument | undefined
  choose: (document: OpenDocument) => Promise<DraftCloseChoice>
  save: (id: string) => Promise<void>
  discard: (id: string) => Promise<void>
  closeFile: (id: string) => Promise<void>
}
export interface DraftCloseItem { document: OpenDocument; action: 'discard' | 'file' }

/** Preparation may save with consent, but never commits a discard. */
export async function prepareDraftClose(ids: string[], operations: DraftCloseOperations): Promise<DraftCloseItem[] | null> {
  const plan: DraftCloseItem[] = []
  for (const id of ids) {
    const document = operations.capture(id)
    if (!document) continue
    const choice = document.kind === 'file' ? 'save' : document.content.trim() ? await operations.choose(document) : 'discard'
    if (choice === 'cancel') return null
    if (choice === 'save') {
      const current = await prepareSavedDocument(id, operations)
      if (!current) return null
      plan.push({ document: current, action: 'file' })
    } else {
      assertUnchanged(document, operations.capture(id))
      plan.push({ document, action: 'discard' })
    }
  }
  return plan
}
async function prepareSavedDocument(id: string, operations: DraftCloseOperations): Promise<OpenDocument | null> {
  await operations.save(id)
  if (operations.capture(id)?.kind !== 'file') return null
  await operations.save(id)
  const current = operations.capture(id)
  if (current?.kind !== 'file' || current.revision !== current.persistedRevision) throw new Error('DRAFT_CLOSE_CHANGED')
  return current
}
function assertUnchanged(expected: OpenDocument, actual: OpenDocument | undefined): void {
  if (!actual || actual.kind !== expected.kind || actual.revision !== expected.revision || actual.content !== expected.content) throw new Error('DRAFT_CLOSE_CHANGED')
}
export async function commitDraftClose(plan: DraftCloseItem[], operations: DraftCloseOperations, keepFiles = false): Promise<void> {
  try {
    for (const item of plan) assertUnchanged(item.document, operations.capture(item.document.id))
    for (const item of plan) {
      assertUnchanged(item.document, operations.capture(item.document.id))
      if (item.action === 'discard') await operations.discard(item.document.id)
      else if (!keepFiles) await operations.closeFile(item.document.id)
    }
  } catch (error) { throw closeError(error) }
}
function closeError(error: unknown): Error { return error instanceof Error ? error : new Error(String(error)) }
