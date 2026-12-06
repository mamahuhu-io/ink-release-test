import { translate, type AppLocale } from '../lib/i18n'

import { invoke } from '@tauri-apps/api/core'
import { isTauri, addMockEntry, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'

import { trackEvent } from '../lib/telemetry'

import type { DocumentRoot } from '../models/documentRoots'

import { requestEditorFocus } from './useEditorFocus'
import type { WikilinkCreationDestination } from '../utils/wikilinkCreation'
import { buildCreationCollisionMessage } from './documentCreationPlans'
import type { ResolvedEntry } from './documentCreationPlans'
import { planNewDocumentCreation } from './documentCreationPlans'

function isAlreadyExistsError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /already exists|file exists|eexist/i.test(message)
}

export function createPersistFailureMessage(entry: FileEntry, error: unknown, locale: AppLocale = 'en'): string {
  if (isAlreadyExistsError(error)) {
    return buildCreationCollisionMessage({
      locale,
      title: entry.title,
      path: entry.path,
    })
  }
  return translate(locale, 'document.create.failed')
}

interface PersistNewDocumentRequest {
  path: string
  content: string
  documentRootPath?: string
}

function createDocumentContentArgs({ path, content, documentRootPath }: PersistNewDocumentRequest): Record<string, unknown> {
  return documentRootPath ? { path, content, documentRootPath: documentRootPath } : { path, content }
}

/** Persist a newly created document to disk. Returns a Promise for error handling. */
export function persistNewDocument(request: PersistNewDocumentRequest): Promise<void> {
  const args = createDocumentContentArgs(request)
  if (!isTauri()) return mockInvoke<void>('save_document_source', args).then(() => {})
  return invoke<void>('create_document_source', args).then(() => {})
}

export function addEntryWithMock(entry: FileEntry, content: string, addEntry: (e: FileEntry) => void) {
  if (!isTauri()) addMockEntry(entry, content)
  addEntry(entry)
}

/** Dispatch focus-editor event with perf timing marker. */
export function signalFocusEditor(opts?: { selectTitle?: boolean; path?: string }): void {
  const detail = {
    t0: performance.now(),
    selectTitle: opts?.selectTitle ?? false,
    path: opts?.path ?? null,
  }
  requestEditorFocus(detail)
}

interface PersistCallbacks {
  onStart?: (p: string) => void
  onEnd?: (p: string) => void
  onPersisted?: (path: string) => void
}

/** Persist to disk; track pending state via onStart/onEnd. */
export function persistOptimistic(request: PersistNewDocumentRequest, cbs: PersistCallbacks): Promise<void> {
  cbs.onStart?.(request.path)
  return persistNewDocument(request)
    .then(() => {
    cbs.onPersisted?.(request.path)
    })
    .finally(() => {
    cbs.onEnd?.(request.path)
  })
}

export interface PersistResolvedOptions {
  openTab?: boolean
}

type PersistResolvedEntryFn = (resolved: ResolvedEntry, options?: PersistResolvedOptions) => Promise<void>

interface CreationDeps {
  locale?: AppLocale
  preferredCreationRootPath?: string | null
  entries: FileEntry[]
  documentRootPath: string
  documentRoots?: readonly DocumentRoot[]
  setToastMessage: (msg: string | null) => void
  persistResolvedEntry: PersistResolvedEntryFn
}

interface DocumentCreationRequest extends CreationDeps {
  destination?: WikilinkCreationDestination
  focusEditor?: boolean
  title: string
  creationPath?: 'plus_button' | 'quick_open' | 'wikilink'
}

export async function createNamedDocument(options: DocumentCreationRequest): Promise<boolean> {
  const { locale, creationPath, preferredCreationRootPath, destination, entries, focusEditor, persistResolvedEntry, setToastMessage, title, documentRootPath, documentRoots } = options
  const plan = planNewDocumentCreation({
    locale,
    destination,
    entries,
    title,
    documentRootPath,
    preferredCreationRootPath,
    documentRoots,
  })
  if (plan.status === 'blocked') {
    setToastMessage(plan.message)
    return false
  }

  try {
    await persistResolvedEntry(plan.resolved)
    if (focusEditor) signalFocusEditor({ path: plan.resolved.entry.path })
    if (creationPath) {
      trackEvent('note_created', {
        has_type: 0,
        creation_path: creationPath,
      })
    }
    return true
  } catch (error) {
    setToastMessage(createPersistFailureMessage(plan.resolved.entry, error, locale))
    return false
  }
}
