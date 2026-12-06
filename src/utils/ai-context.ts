/**
 * AI contextual chat — builds a structured context snapshot from the active document,
 * open tabs, document metadata, and optional explicit document references.
 */

import type { FileEntry } from '../types'
import { wikilinkTarget, resolveEntry } from './wikilink'
import { splitFrontmatter } from './wikilinks'

/** Extract only the body text from raw file content (strips YAML frontmatter). */
function extractBody(rawContent: string): string {
  const [, body] = splitFrontmatter(rawContent)
  return body.trim()
}

/** Resolve a link target string to a FileEntry by matching title, aliases, or filename stem.
 *  Delegates to the unified resolveEntry for consistent matching. */
export function resolveTarget(target: string, entries: FileEntry[]): FileEntry | undefined {
  return resolveEntry(entries, target)
}

/** Collect first-degree linked documents from the active entry. */
export function collectLinkedEntries(
  active: FileEntry,
  entries: FileEntry[],
): FileEntry[] {
  const seen = new Set<string>([active.path])
  const linked: FileEntry[] = []

  const addTarget = (target: string) => {
    const entry = resolveTarget(target, entries)
    if (entry && !seen.has(entry.path)) {
      seen.add(entry.path)
      linked.push(entry)
    }
  }

  for (const target of active.outgoingLinks) {
    addTarget(target)
  }

  for (const refs of Object.values(active.relationships)) {
    for (const ref of refs) {
      addTarget(wikilinkTarget(ref))
    }
  }

  for (const ref of active.belongsTo) {
    addTarget(wikilinkTarget(ref))
  }
  for (const ref of active.relatedTo) {
    addTarget(wikilinkTarget(ref))
  }

  return linked
}

/** A document reference from the user's [[wikilink]] selection in the chat input. */
export interface DocumentReference {
  title: string
  path: string
  type?: string | null
  content?: string
}

/** Lightweight document summary for the context snapshot. */
export interface DocumentListItem {
  path: string
  title: string
  type: string
}

/** Parameters for building the structured context snapshot. */
export interface ContextSnapshotParams {
  activeEntry: FileEntry
  /** Direct content of the active document from the editor tab (most reliable source). */
  activeDocumentContent?: string
  openTabs?: FileEntry[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
  entries: FileEntry[]
  references?: DocumentReference[]
}

const MAX_ACTIVE_DOCUMENT_BODY_CHARS = 24_000
const ACTIVE_DOCUMENT_BODY_HEAD_CHARS = 16_000
const ACTIVE_DOCUMENT_BODY_TAIL_CHARS = 4_000
const MAX_REFERENCED_DOCUMENT_BODY_CHARS = 12_000
const REFERENCED_DOCUMENT_BODY_HEAD_CHARS = 8_000
const REFERENCED_DOCUMENT_BODY_TAIL_CHARS = 2_000
const MAX_DOCUMENT_LIST_ITEMS = 100

interface ActiveDocumentBody {
  body: string
  bodyTruncated?: {
    shownChars: number
    totalChars: number
    strategy: 'head-tail'
  }
}

function isPresentValue(value: unknown): boolean {
  if (value === null) return false
  if (value === undefined) return false
  if (value === '') return false
  return true
}

function assignIfPresent(target: Record<string, unknown>, key: string, value: unknown): void {
  if (isPresentValue(value)) Reflect.set(target, key, value)
}

function assignIfNonEmpty(target: Record<string, unknown>, key: string, values: unknown[]): void {
  if (values.length > 0) {
    Reflect.set(target, key, values)
  }
}

function propertyString(value: unknown): string | undefined {
  if (!isPresentValue(value)) return undefined
  return typeof value === 'string' ? value : String(value)
}

function entryFrontmatter(e: FileEntry): Record<string, unknown> {
  const fm: Record<string, unknown> = {}
  assignIfPresent(fm, 'type', e.isA)
  assignIfPresent(fm, 'status', e.status)
  assignIfPresent(fm, 'owner', propertyString(e.properties?.Owner ?? e.properties?.owner))
  assignIfPresent(fm, 'cadence', propertyString(e.properties?.Cadence ?? e.properties?.cadence))
  assignIfNonEmpty(fm, 'belongsTo', e.belongsTo)
  assignIfNonEmpty(fm, 'relatedTo', e.relatedTo)
  assignIfNonEmpty(fm, 'relationships', Object.keys(e.relationships))
  if (fm.relationships) fm.relationships = e.relationships
  return fm
}

function unavailableBodyInstruction(activeEntry: FileEntry): string {
  return `[Content not available in editor context — use get_document("${activeEntry.path}") to read the full document (${activeEntry.wordCount} words)]`
}

function truncatedBodyInstruction(path: string, omittedChars: number): string {
  return [
    '[Active document body truncated by Ink to keep CLI agent context within provider limits.',
    `Omitted approximately ${omittedChars} characters from the middle.`,
    `Use get_document("${path}") to read the full document before making content-sensitive edits or summaries.]`,
  ].join(' ')
}

function truncatedReferencedBodyInstruction(path: string, omittedChars: number): string {
  return [
    '[Referenced document body truncated by Ink to keep CLI agent context within provider limits.',
    `Omitted approximately ${omittedChars} characters from the middle.`,
    `Use get_document("${path}") to read the full document before making content-sensitive edits or summaries.]`,
  ].join(' ')
}

function compactActiveDocumentBody(body: string, path: string): ActiveDocumentBody {
  if (body.length <= MAX_ACTIVE_DOCUMENT_BODY_CHARS) {
    return { body }
  }

  const head = body.slice(0, ACTIVE_DOCUMENT_BODY_HEAD_CHARS).trimEnd()
  const tail = body.slice(-ACTIVE_DOCUMENT_BODY_TAIL_CHARS).trimStart()
  const omittedChars = Math.max(0, body.length - ACTIVE_DOCUMENT_BODY_HEAD_CHARS - ACTIVE_DOCUMENT_BODY_TAIL_CHARS)

  return {
    body: `${head}\n\n${truncatedBodyInstruction(path, omittedChars)}\n\n${tail}`,
    bodyTruncated: {
      shownChars: ACTIVE_DOCUMENT_BODY_HEAD_CHARS + ACTIVE_DOCUMENT_BODY_TAIL_CHARS,
      totalChars: body.length,
      strategy: 'head-tail',
    },
  }
}

function compactReferencedDocumentBody(body: string, path: string): ActiveDocumentBody {
  if (body.length <= MAX_REFERENCED_DOCUMENT_BODY_CHARS) {
    return { body }
  }

  const head = body.slice(0, REFERENCED_DOCUMENT_BODY_HEAD_CHARS).trimEnd()
  const tail = body.slice(-REFERENCED_DOCUMENT_BODY_TAIL_CHARS).trimStart()
  const omittedChars = Math.max(0, body.length - REFERENCED_DOCUMENT_BODY_HEAD_CHARS - REFERENCED_DOCUMENT_BODY_TAIL_CHARS)

  return {
    body: `${head}\n\n${truncatedReferencedBodyInstruction(path, omittedChars)}\n\n${tail}`,
    bodyTruncated: {
      shownChars: REFERENCED_DOCUMENT_BODY_HEAD_CHARS + REFERENCED_DOCUMENT_BODY_TAIL_CHARS,
      totalChars: body.length,
      strategy: 'head-tail',
    },
  }
}

function activeDocumentBody(activeEntry: FileEntry, activeDocumentContent?: string): ActiveDocumentBody {
  const body = extractBody(activeDocumentContent || '')
  if (!body && activeEntry.wordCount > 0) {
    return { body: unavailableBodyInstruction(activeEntry) }
  }
  return compactActiveDocumentBody(body, activeEntry.path)
}

function activeDocumentSnapshot(activeEntry: FileEntry, activeDocumentContent?: string): Record<string, unknown> {
  const bodySnapshot = activeDocumentBody(activeEntry, activeDocumentContent)
  const note: Record<string, unknown> = {
    path: activeEntry.path,
    title: activeEntry.title,
    type: activeEntry.isA ?? 'Note',
    frontmatter: entryFrontmatter(activeEntry),
    body: bodySnapshot.body,
    wordCount: activeEntry.wordCount,
  }
  assignIfPresent(note, 'bodyTruncated', bodySnapshot.bodyTruncated)
  return note
}

function appendOpenTabs(snapshot: Record<string, unknown>, activeEntry: FileEntry, openTabs?: FileEntry[]): void {
  const otherTabs = openTabs?.filter(t => t.path !== activeEntry.path)
  if (!otherTabs?.length) return

  snapshot.openTabs = otherTabs.map(t => ({
    path: t.path,
    title: t.title,
    type: t.isA ?? 'Note',
    frontmatter: entryFrontmatter(t),
  }))
}

function appendDocumentList(snapshot: Record<string, unknown>, documentList?: DocumentListItem[]): void {
  if (!documentList?.length) return

  snapshot.documentList = documentList.slice(0, MAX_DOCUMENT_LIST_ITEMS)
  if (documentList.length > MAX_DOCUMENT_LIST_ITEMS) {
    snapshot.documentListTruncated = { shown: MAX_DOCUMENT_LIST_ITEMS, total: documentList.length }
  }
}

function hasDocumentListFilter(documentListFilter?: { type: string | null; query: string }): boolean {
  return Boolean(documentListFilter?.type || documentListFilter?.query)
}

function referencedDocumentSnapshot(ref: DocumentReference): Record<string, unknown> {
  const note: Record<string, unknown> = {
    path: ref.path,
    title: ref.title,
    type: ref.type ?? 'Note',
  }

  if (ref.content === undefined) {
    note.body = `[Referenced document content not embedded — use get_document("${ref.path}") to read the full document before answering about it.]`
    return note
  }

  const bodySnapshot = compactReferencedDocumentBody(extractBody(ref.content), ref.path)
  note.body = bodySnapshot.body
  assignIfPresent(note, 'bodyTruncated', bodySnapshot.bodyTruncated)
  return note
}

function referencedDocumentsSnapshot(references?: DocumentReference[]): Record<string, unknown>[] {
  return references?.map(referencedDocumentSnapshot) ?? []
}

function appendReferencedDocuments(snapshot: Record<string, unknown>, references?: DocumentReference[]): void {
  const referencedDocuments = referencedDocumentsSnapshot(references)
  if (!referencedDocuments.length) return

  snapshot.referencedDocuments = referencedDocuments
}

function documentSummary(entries: FileEntry[]): Record<string, unknown> {
  const types = new Set<string>()
  for (const e of entries) {
    if (e.isA) types.add(e.isA)
  }
  return {
    types: [...types].sort(),
    totalDocuments: entries.length,
  }
}

function contextSnapshot(params: ContextSnapshotParams): Record<string, unknown> {
  const { activeEntry, activeDocumentContent, openTabs, documentList, documentListFilter, entries, references } = params
  const snapshot: Record<string, unknown> = {
    activeDocument: activeDocumentSnapshot(activeEntry, activeDocumentContent),
  }

  appendOpenTabs(snapshot, activeEntry, openTabs)
  appendDocumentList(snapshot, documentList)
  if (hasDocumentListFilter(documentListFilter)) snapshot.documentListFilter = documentListFilter
  snapshot.documents = documentSummary(entries)
  appendReferencedDocuments(snapshot, references)
  return snapshot
}

/** Build a structured context snapshot as a system prompt for Claude. */
export function buildContextSnapshot(params: ContextSnapshotParams): string {
  const snapshot = contextSnapshot(params)

  const preamble = [
    'You are an AI assistant integrated into Ink, a local-first Markdown document editor.',
    'The user is viewing a specific document. Use the structured context below to answer questions accurately.',
    'You can also use MCP tools to search, read, create, or edit documents in the document folders.',
    'If the body field is empty or truncated, use get_document to read the full document from disk before content-sensitive edits or summaries.',
    'Reference documents using standard Markdown links with relative file paths. Preserve user frontmatter; never add application metadata.',
  ].join('\n')

  return `${preamble}\n\n## Context Snapshot\n\`\`\`json\n${JSON.stringify(snapshot, null, 2)}\n\`\`\``
}

export function formatPromptWithReferences(text: string, references?: DocumentReference[]): string {
  const referencedDocuments = referencedDocumentsSnapshot(references)
  if (!referencedDocuments.length) return text

  return [
    text,
    '',
    '## Referenced Documents',
    'The user explicitly referenced these documents in the prompt. Use their bodies as first-class context.',
    '```json',
    JSON.stringify(referencedDocuments, null, 2),
    '```',
  ].join('\n')
}
