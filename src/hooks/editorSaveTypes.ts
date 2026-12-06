import type { MutableRefObject, SetStateAction } from 'react'
import type { createTranslator, AppLocale } from '../lib/i18n'
import type { FileEntry } from '../types'
import type { PersistenceScope } from '../utils/documentPathScope'

export interface Tab {
  entry: FileEntry
  content: string
}

export interface EditorSaveConfig {
  updateDocumentContent: (path: string, content: string) => void
  setTabs: (fn: SetStateAction<Tab[]>) => void
  setToastMessage: (msg: string | null) => void
  onAfterSave?: () => void
  /** Called immediately before content is persisted to disk. */
  onBeforePersist?: (path: string) => void
  /** Called after content is persisted — used to clear unsaved state and live-reload themes. */
  onDocumentPersisted?: (path: string, content: string) => void
  /** Resolve stale paths (for example after a note rename) before persisting buffered content. */
  resolvePath?: (path: string) => string
  /** Wait for an in-flight path change to settle before persisting buffered content. */
  resolvePathBeforeSave?: (path: string) => Promise<string>
  /** False when editor state is present but no document root is available to receive writes. */
  canPersist?: boolean
  /** Clears pending debounced content when the persistence target changes. */
  persistenceScope?: PersistenceScope
  disabledSaveMessage?: string
  locale?: AppLocale
}

export type Translator = ReturnType<typeof createTranslator>

export interface PendingContent {
  path: string
  content: string
}

export interface InFlightPendingSave {
  pending: PendingContent
  promise: Promise<boolean>
}

export interface PersistPendingContentParams {
  pending: PendingContent
  pendingContentRef: MutableRefObject<PendingContent | null>
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
}

export interface ReusableInFlightSaveParams {
  inFlightSave: InFlightPendingSave | null
  pending: PendingContent
  pathFilter?: string
  resolvePath?: EditorSaveConfig['resolvePath']
}

export interface EditorSaveCommandsParams {
  pendingContentRef: MutableRefObject<PendingContent | null>
  autoSaveTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>
  setTabs: EditorSaveConfig['setTabs']
  setToastMessage: EditorSaveConfig['setToastMessage']
  saveDocument: (path: string, content: string) => Promise<void>
  onAfterSave: () => void
  onAfterSaveRef: MutableRefObject<() => void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
  persistenceScope?: EditorSaveConfig['persistenceScope']
  disabledSaveMessage: string
  t: Translator
}

