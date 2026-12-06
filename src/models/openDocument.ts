import type { FileEntry } from '../types'

interface DocumentBuffer {
  readonly id: string
  readonly content: string
  readonly revision: number
}

export interface DraftDocument extends DocumentBuffer {
  readonly kind: 'draft'
  readonly backedUpRevision: number | null
  readonly suggestedName?: string
  readonly suggestedDirectory?: string
}

export interface FileDocument extends DocumentBuffer {
  readonly kind: 'file'
  readonly entry: FileEntry
  readonly persistedRevision: number
}

export type OpenDocument = DraftDocument | FileDocument
type DraftSuggestions = Pick<DraftDocument, 'suggestedName' | 'suggestedDirectory'>

export interface StoredDraftSnapshot {
  id: string
  revision: number
  source: { content: string; suggestedName: string | null; suggestedDirectory: string | null }
}

export function createDraftDocument(suggestions: DraftSuggestions = {}): DraftDocument {
  return { ...suggestions, id: crypto.randomUUID(), kind: 'draft', content: '', revision: 0, backedUpRevision: null }
}

export function restoreDraftDocument(snapshot: StoredDraftSnapshot): DraftDocument {
  const canonicalId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
  if (!canonicalId.test(snapshot.id) || snapshot.id === '00000000-0000-0000-0000-000000000000') {
    throw new Error('Invalid document identity')
  }
  validateRevision(snapshot.revision, Number.MAX_SAFE_INTEGER)
  return { kind: 'draft', id: snapshot.id, content: snapshot.source.content,
    revision: snapshot.revision, backedUpRevision: snapshot.revision,
    suggestedName: snapshot.source.suggestedName ?? undefined,
    suggestedDirectory: snapshot.source.suggestedDirectory ?? undefined }
}

export function editOpenDocument<T extends OpenDocument>(document: T, content: string): T {
  if (document.content === content) return document
  const revision = document.revision + 1
  validateRevision(revision, Number.MAX_SAFE_INTEGER)
  return { ...document, content, revision }
}

function validateRevision(revision: number, maximum: number): void {
  if (!Number.isSafeInteger(revision) || revision < 0 || revision > maximum) {
    throw new Error('Invalid document revision')
  }
}

export function acknowledgeDraftBackup(draft: DraftDocument, revision: number): DraftDocument {
  validateRevision(revision, draft.revision)
  return { ...draft, backedUpRevision: Math.max(draft.backedUpRevision ?? 0, revision) }
}

/** Caller must finish authorized file/attachment writes before binding the snapshot. */
export function bindDraftToFile(draft: DraftDocument, entry: FileEntry, revision: number): FileDocument {
  validateRevision(revision, draft.revision)
  return { kind: 'file', id: draft.id, content: draft.content, revision: draft.revision, persistedRevision: revision, entry }
}
