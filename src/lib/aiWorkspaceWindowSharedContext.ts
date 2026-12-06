import type { AiWorkspaceWindowContext } from '../utils/openAiWorkspaceWindow'
import type { DocumentListItem } from '../utils/ai-context'
import type { FileEntry } from '../types'
import { createCrossWindowPersistedStore } from './crossWindowPersistedStore'

const STORAGE_KEY = 'ink:ai-workspace-window-context:v1'
const BROADCAST_CHANNEL = 'ink-ai-workspace-window-context'

export interface AiWorkspaceWindowSharedContext extends AiWorkspaceWindowContext {
  activeEntry?: FileEntry | null
  activeDocumentContent?: string | null
  entries?: FileEntry[]
  documentList?: DocumentListItem[]
  documentListFilter?: { type: string | null; query: string }
  openTabs?: FileEntry[]
}

const EMPTY_CONTEXT: AiWorkspaceWindowSharedContext = {}

const contextStore = createCrossWindowPersistedStore<AiWorkspaceWindowSharedContext>({
  broadcastChannelName: BROADCAST_CHANNEL,
  broadcastMessage: { type: 'ai-workspace-window-context-updated' },
  emptySnapshot: EMPTY_CONTEXT,
  sanitizeStoredValue: (value) => sanitizeContext(value),
  storageKey: STORAGE_KEY,
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFileEntry(value: unknown): value is FileEntry {
  if (!isRecord(value)) return false
  return typeof value.path === 'string'
    && typeof value.filename === 'string'
    && typeof value.title === 'string'
    && Array.isArray(value.aliases)
}

function isDocumentListItem(value: unknown): value is DocumentListItem {
  if (!isRecord(value)) return false
  return typeof value.path === 'string'
    && typeof value.title === 'string'
    && typeof value.type === 'string'
}

function sanitizeEntries(value: unknown): FileEntry[] | undefined {
  if (!Array.isArray(value)) return undefined
  const entries = value.filter(isFileEntry)
  return entries.length > 0 ? entries : undefined
}

function sanitizeDocumentList(value: unknown): DocumentListItem[] | undefined {
  if (!Array.isArray(value)) return undefined
  const documentList = value.filter(isDocumentListItem)
  return documentList.length > 0 ? documentList : undefined
}

function sanitizeDocumentListFilter(value: unknown): AiWorkspaceWindowSharedContext['documentListFilter'] {
  if (!isRecord(value)) return undefined
  return {
    type: typeof value.type === 'string' ? value.type : null,
    query: typeof value.query === 'string' ? value.query : '',
  }
}

function sanitizeContext(value: unknown): AiWorkspaceWindowSharedContext {
  if (!isRecord(value)) return EMPTY_CONTEXT
  const activeEntry = value.activeEntry === null || isFileEntry(value.activeEntry)
    ? value.activeEntry
    : undefined

  return {
    activeConversationId: typeof value.activeConversationId === 'string' ? value.activeConversationId : undefined,
    activeEntry,
    activeDocumentContent: typeof value.activeDocumentContent === 'string' ? value.activeDocumentContent : null,
    entries: sanitizeEntries(value.entries),
    documentList: sanitizeDocumentList(value.documentList),
    documentListFilter: sanitizeDocumentListFilter(value.documentListFilter),
    openTabs: sanitizeEntries(value.openTabs),
    documentRootPath: typeof value.documentRootPath === 'string' ? value.documentRootPath : undefined,
    documentRootPaths: Array.isArray(value.documentRootPaths)
      ? value.documentRootPaths.filter((item): item is string => typeof item === 'string')
      : undefined,
  }
}

function cloneEntryForWindowContext(entry: FileEntry): FileEntry {
  return {
    ...entry,
    createdAt: entry.createdAt ?? null,
    modifiedAt: entry.modifiedAt ?? null,
    aliases: [...entry.aliases],
    belongsTo: [...entry.belongsTo],
    relatedTo: [...entry.relatedTo],
    outgoingLinks: [...entry.outgoingLinks],
    listPropertiesDisplay: [...entry.listPropertiesDisplay],
    properties: { ...entry.properties },
    relationships: Object.fromEntries(
      Object.entries(entry.relationships).map(([key, values]) => [key, [...values]]),
    ),
  }
}

function cloneContextForWindow(nextContext: AiWorkspaceWindowSharedContext): AiWorkspaceWindowSharedContext {
  return {
    ...nextContext,
    activeEntry: nextContext.activeEntry ? cloneEntryForWindowContext(nextContext.activeEntry) : nextContext.activeEntry,
    entries: nextContext.entries?.map(cloneEntryForWindowContext),
    openTabs: nextContext.openTabs?.map(cloneEntryForWindowContext),
    documentList: nextContext.documentList?.map((item) => ({ ...item })),
    documentListFilter: nextContext.documentListFilter ? { ...nextContext.documentListFilter } : nextContext.documentListFilter,
    documentRootPaths: nextContext.documentRootPaths ? [...nextContext.documentRootPaths] : nextContext.documentRootPaths,
  }
}

export function aiWorkspaceWindowSharedContextSnapshot(): AiWorkspaceWindowSharedContext {
  return contextStore.getSnapshot()
}

export function subscribeAiWorkspaceWindowSharedContext(listener: () => void): () => void {
  return contextStore.subscribe(listener)
}

export function publishAiWorkspaceWindowSharedContext(nextContext: AiWorkspaceWindowSharedContext): void {
  contextStore.publishSnapshot(cloneContextForWindow(nextContext))
}

contextStore.ensureCrossWindowSync()
