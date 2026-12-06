import { translate, type AppLocale } from '../lib/i18n'
import { useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../mock-tauri/index'
import { pickFolder } from '../utils/folderPicker'
import { pickDocumentDestination } from '../utils/documentDialogs'
import { documentDirectory } from '../utils/documentDirectory'
import { documentRootForPath } from '../utils/documentPaths'
import { filePathFilename, joinDocumentRootPath } from '../utils/filePathIdentity'

import type { FileEntry } from '../types'
import { slugifyDocumentStem as slugify } from '../utils/documentSlug'

import type { DocumentRoot } from '../models/documentRoots'
import { useCreateDocumentInFolderRequests } from './documentCreationRequests'

import { resolveWikilinkCreationRequest, type WikilinkCreationRequest } from '../utils/wikilinkCreation'
import type { ResolvedEntry } from './documentCreationPlans'
import type { PersistResolvedOptions } from './documentCreationPersistence'
import { addEntryWithMock } from './documentCreationPersistence'
import { persistOptimistic } from './documentCreationPersistence'
import { createNamedDocument } from './documentCreationPersistence'
import { useImmediateCreateQueue } from './useImmediateDocumentCreation'
export type { NewEntryParams } from './documentCreationContent'
export { buildNewEntry } from './documentCreationContent'
export type { DocumentContentParams } from './documentCreationContent'
export { buildDocumentContent } from './documentCreationContent'
export type { NewDocumentParams } from './documentCreationPlans'
export { resolveNewDocument } from './documentCreationPlans'
export type { DocumentCreationPlan } from './documentCreationPlans'
export { planNewDocumentCreation } from './documentCreationPlans'
export { persistNewDocument } from './documentCreationPersistence'
export { RAPID_CREATE_DOCUMENT_SETTLE_MS } from './useImmediateDocumentCreation'
export type { ImmediateCreateOptions } from './useImmediateDocumentCreation'

export { slugify }

export interface DocumentCreationConfig {
  locale?: AppLocale
  addEntry: (entry: FileEntry) => void
  removeEntry: (path: string) => void
  entries: FileEntry[]
  setToastMessage: (msg: string | null) => void
  documentRootPath: string
  preferredCreationRootPath?: string | null
  documentRoots?: readonly DocumentRoot[]
  addPendingSave?: (path: string) => void
  removePendingSave?: (path: string) => void
  trackUnsaved?: (path: string) => void
  clearUnsaved?: (path: string) => void
  unsavedPaths?: Set<string>
  markContentPending?: (path: string, content: string) => void
  onNewDocumentPersisted?: (path: string) => void
}

interface CreationTabDeps {
  openTabWithContent: (entry: FileEntry, content: string) => void
}

function usePersistResolvedEntry(config: DocumentCreationConfig, openTabWithContent: CreationTabDeps['openTabWithContent']) {
  const { addEntry, removeEntry, addPendingSave, removePendingSave, onNewDocumentPersisted } = config
  const persistResolvedEntry = useCallback(
    async (resolved: ResolvedEntry, options?: PersistResolvedOptions): Promise<void> => {
      if (options?.openTab !== false) openTabWithContent(resolved.entry, resolved.content)
      addEntryWithMock(resolved.entry, resolved.content, addEntry)
      try {
        await persistOptimistic(
          {
            path: resolved.entry.path,
            content: resolved.content,
            documentRootPath: resolved.entry.workspace?.path,
          },
          {
            onStart: addPendingSave,
            onEnd: removePendingSave,
            onPersisted: onNewDocumentPersisted,
          },
        )
      } catch (error) {
        removeEntry(resolved.entry.path)
        throw error
      }
    },
    [
      openTabWithContent,
      addEntry,
      addPendingSave,
      removePendingSave,
      onNewDocumentPersisted,
      removeEntry,
    ],
  )
  return persistResolvedEntry
}

type NamedCreationOptions = Pick<
  DocumentCreationConfig,
  'locale' | 'preferredCreationRootPath' | 'entries' | 'setToastMessage' | 'documentRootPath' | 'documentRoots'
> & {
  persistResolvedEntry: (resolved: ResolvedEntry, options?: PersistResolvedOptions) => Promise<void>
}

async function chooseQualifiedWikilinkDestination(request: WikilinkCreationRequest, locale: AppLocale): Promise<WikilinkCreationRequest | null> {
  const relativePath = request.destination.relativePath
  const selected = await pickDocumentDestination(relativePath, locale, relativePath)
  if (!selected) return null
  const path = isTauri() ? await invoke<string>('authorize_document_file', { path: selected }) : selected
  const directory = documentDirectory(path)
  if (!documentRootForPath(path, [directory])) throw new Error(translate(locale, 'save.error.invalidPath'))
  return { ...request, destination: { documentRootPath: directory, relativePath: filePathFilename(path) } }
}

async function chooseWikilinkDestination(request: WikilinkCreationRequest, locale: AppLocale): Promise<WikilinkCreationRequest | null> {
  if (request.destination.documentRootPath.trim()) return request
  if (request.destination.relativePath.includes('/')) return chooseQualifiedWikilinkDestination(request, locale)
  const folder = await pickFolder(translate(locale, 'document.move.description', { title: request.title }))
  if (!folder) return null
  const destination = { ...request.destination, documentRootPath: folder }
  if (isTauri()) {
    await invoke('authorize_document_file', { path: joinDocumentRootPath(folder, destination.relativePath) })
  }
  return { ...request, destination }
}

function useCreateDocumentFromWikilink(options: NamedCreationOptions) {
  const { locale, preferredCreationRootPath, entries, persistResolvedEntry, setToastMessage, documentRootPath, documentRoots } = options
  return useCallback(
    async (target: string, sourceEntry?: FileEntry): Promise<boolean> => {
      const resolved = resolveWikilinkCreationRequest({
        fallbackDocumentRootPath: documentRootPath,
        sourceEntry,
        target,
        documentRoots: documentRoots,
      })
      const request = resolved ? await chooseWikilinkDestination(resolved, locale ?? 'en') : null
      if (!request) return false
      return createNamedDocument({
        locale,
        entries,
        documentRootPath,
        preferredCreationRootPath,
        documentRoots,
        setToastMessage,
        persistResolvedEntry,
        destination: request.destination,
        focusEditor: true,
        title: request.title,
        creationPath: 'wikilink',
      })
    },
    [locale, entries, documentRootPath, preferredCreationRootPath, documentRoots, setToastMessage, persistResolvedEntry],
  )
}

function useNamedCreationActions(options: NamedCreationOptions) {
  const { locale, preferredCreationRootPath, entries, persistResolvedEntry, setToastMessage, documentRootPath, documentRoots } = options
  const handleCreateDocumentFromWikilink = useCreateDocumentFromWikilink(options)
  const handleCreateDocument = useCallback(
    (title: string, creationPath: 'plus_button' | 'quick_open' = 'plus_button'): Promise<boolean> =>
      createNamedDocument({
        locale,
        entries,
        documentRootPath,
        preferredCreationRootPath,
        documentRoots,
        setToastMessage,
        persistResolvedEntry,
        title,
        creationPath,
      }),
    [locale, entries, documentRootPath, preferredCreationRootPath, documentRoots, setToastMessage, persistResolvedEntry],
  )

  return {
    handleCreateDocument,
    handleCreateDocumentFromWikilink,
  }
}

export function useDocumentCreation(config: DocumentCreationConfig, tabDeps: CreationTabDeps) {
  const { locale, addEntry, preferredCreationRootPath, entries, setToastMessage, addPendingSave, removePendingSave, documentRootPath, documentRoots, onNewDocumentPersisted } = config
  const { openTabWithContent } = tabDeps
  const persistResolvedEntry = usePersistResolvedEntry(config, openTabWithContent)
  const {
    handleCreateDocument,
    handleCreateDocumentFromWikilink,
  } =
    useNamedCreationActions({ locale, preferredCreationRootPath, entries, persistResolvedEntry, setToastMessage, documentRootPath, documentRoots })

  const handleCreateDocumentImmediate = useImmediateCreateQueue({
    locale,
    entries,
    documentRootPath,
    preferredCreationRootPath,
    documentRoots,
    addEntry,
    addPendingSave,
    openTabWithContent,
    onNewDocumentPersisted,
    removePendingSave,
    setToastMessage,
  })
  useCreateDocumentInFolderRequests(handleCreateDocumentImmediate)

  return {
    handleCreateDocument,
    handleCreateDocumentFromWikilink,
    handleCreateDocumentImmediate,
  }
}
