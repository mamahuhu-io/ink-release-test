import { useEffect, useRef, type RefObject } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import {
  getDocumentWindowPathCandidates,
  type DocumentWindowParams,
} from '../utils/windowMode'

interface DocumentWindowActions {
  handleSelectDocument: (entry: FileEntry) => unknown
  openTabWithContent: (entry: FileEntry, content: string) => unknown
}

interface UseDocumentWindowLifecycleArgs extends DocumentWindowActions {
  activeTabPath: string | null
  documentWindowParams: DocumentWindowParams | null
  setToastMessage: (message: string) => void
  tabs: Array<{ entry: FileEntry }>
}

interface OpenDocumentWindowArgs {
  actionsRef: RefObject<DocumentWindowActions>
  missingPathRef: RefObject<string | null>
  documentWindowParams: DocumentWindowParams
  openedRef: RefObject<boolean>
  setToastMessage: (message: string) => void
}

interface OpenResolvedDocumentWindowEntryArgs extends Omit<OpenDocumentWindowArgs, 'setToastMessage'> {
  entry: FileEntry
}

async function resolveDocumentWindowCandidate(path: string, documentRootPath: string): Promise<FileEntry | undefined> {
  try {
    if (isTauri()) await invoke('authorize_document_file', { path })
    const request = { path, documentRootPath: documentRootPath }
    const entry = isTauri()
      ? await invoke<FileEntry | null>('read_file_entry', request)
      : await mockInvoke<FileEntry | null>('read_file_entry', request)
    return entry ?? undefined
  } catch (error) {
    console.warn('Failed to resolve document window candidate:', error)
  }
}

function resolveDocumentWindowEntry(documentWindowParams: DocumentWindowParams): Promise<FileEntry | undefined> {
  return getDocumentWindowPathCandidates(documentWindowParams).reduce<Promise<FileEntry | undefined>>(
    (pending, path) => pending.then(entry => entry ?? resolveDocumentWindowCandidate(path, documentWindowParams.documentRootPath)),
    Promise.resolve(undefined),
  )
}

async function loadDocumentWindowContent(path: string, documentRootPath: string): Promise<string> {
  const request = { path, documentRootPath: documentRootPath }
  if (!isTauri()) return mockInvoke<string>('read_document_source', request)

  await invoke('sync_document_asset_scope', { path })
  return invoke<string>('read_document_source', request)
}
export async function syncDocumentRootAssetScope(documentRootPath: string): Promise<void> {
  if (!isTauri() || !documentRootPath.trim()) return
  await invoke('sync_document_root_asset_scope_for_window', { documentRootPath })
}

async function openDocumentWindowEntry({
  actionsRef,
  entry,
  missingPathRef,
  documentWindowParams,
  openedRef,
}: OpenResolvedDocumentWindowEntryArgs): Promise<void> {
  try {
    const content = await loadDocumentWindowContent(entry.path, documentWindowParams.documentRootPath)
    if (openedRef.current) return
    openedRef.current = true
    missingPathRef.current = null
    actionsRef.current.openTabWithContent(entry, content)
  } catch (error) {
    console.warn('Failed to load document window content before opening fallback:', error)
    if (openedRef.current) return
    openedRef.current = true
    missingPathRef.current = null
    void Promise.resolve(actionsRef.current.handleSelectDocument(entry)).catch((selectError) => {
      console.warn('Failed to select document after document-window content fallback:', selectError)
    })
  }
}

function reportMissingDocumentWindowPath({
  missingPathRef,
  documentWindowParams,
  setToastMessage,
}: Pick<OpenDocumentWindowArgs, 'missingPathRef' | 'documentWindowParams' | 'setToastMessage'>): void {
  if (missingPathRef.current === documentWindowParams.filePath) return
  missingPathRef.current = documentWindowParams.filePath
  setToastMessage(`Could not open "${documentWindowParams.documentTitle}" in this window`)
}

async function resolveAndOpenDocumentWindow({
  actionsRef,
  missingPathRef,
  documentWindowParams,
  openedRef,
  setToastMessage,
}: OpenDocumentWindowArgs): Promise<void> {
  const entry = await resolveDocumentWindowEntry(documentWindowParams)
  if (openedRef.current) return
  if (!entry) {
    reportMissingDocumentWindowPath({ missingPathRef, documentWindowParams, setToastMessage })
    return
  }

  await openDocumentWindowEntry({
    actionsRef,
    entry,
    missingPathRef,
    documentWindowParams,
    openedRef,
  })
}

function useDocumentWindowActionsRef({
  handleSelectDocument,
  openTabWithContent,
}: DocumentWindowActions): RefObject<DocumentWindowActions> {
  const actionsRef = useRef<DocumentWindowActions>({ handleSelectDocument, openTabWithContent })

  useEffect(() => {
    actionsRef.current = { handleSelectDocument, openTabWithContent }
  }, [handleSelectDocument, openTabWithContent])

  return actionsRef
}

function useOpenDocumentWindowOnMount(
  documentWindowParams: DocumentWindowParams | null,
  actionsRef: RefObject<DocumentWindowActions>,
  setToastMessage: (message: string) => void,
): void {
  const openedRef = useRef(false)
  const missingPathRef = useRef<string | null>(null)

  useEffect(() => {
    if (!documentWindowParams || openedRef.current) return

    void resolveAndOpenDocumentWindow({
      actionsRef,
      missingPathRef,
      documentWindowParams,
      openedRef,
      setToastMessage,
    })
  }, [actionsRef, documentWindowParams, setToastMessage])
}

function useDocumentWindowTitle(
  documentWindowParams: DocumentWindowParams | null,
  tabs: Array<{ entry: FileEntry }>,
  activeTabPath: string | null,
): void {
  useEffect(() => {
    if (!documentWindowParams) return

    const activeEntry = tabs.find((tab) => tab.entry.path === activeTabPath)?.entry
    const title = activeEntry?.title ?? documentWindowParams.documentTitle
    if (!isTauri()) {
      document.title = title
      return
    }

    import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => {
        getCurrentWindow().setTitle(title)
      })
      .catch((err) => console.warn('[window] Failed to update document window title:', err))
  }, [activeTabPath, documentWindowParams, tabs])
}

export function useDocumentWindowLifecycle({
  activeTabPath,
  handleSelectDocument,
  documentWindowParams,
  openTabWithContent,
  setToastMessage,
  tabs,
}: UseDocumentWindowLifecycleArgs): void {
  const actionsRef = useDocumentWindowActionsRef({ handleSelectDocument, openTabWithContent })

  useOpenDocumentWindowOnMount(documentWindowParams, actionsRef, setToastMessage)
  useDocumentWindowTitle(documentWindowParams, tabs, activeTabPath)
}
