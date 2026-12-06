import { prepareRecoveredDraftSource } from '../lib/draftRecoveredAssets'
import { invoke } from '@tauri-apps/api/core'
import { DocumentRecoveryDialog } from '../components/DocumentRecoveryDialog'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { recoverDocumentDraft, type DocumentDraft } from '../utils/documentDrafts'
import { documentRootForPath } from '../utils/documentPaths'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

type RecoveryOptions = Pick<DocumentSurfaceContext, 'appLocale' | 'documentWindowParams' | 'completeDraftRecovery' | 'flushPendingEditorContentRef' | 'flushPendingRawContentRef' | 'loadDocumentEntry'> & {
  documentActions: Pick<DocumentSurfaceContext['documentActions'], 'adoptRecoveryCopy'>
  fileIndex: Pick<DocumentSurfaceContext['fileIndex'], 'isLoading' | 'addEntry'>
  documentRoots: Pick<DocumentSurfaceContext['documentRoots'], 'paths'>
  documentAccess: Pick<DocumentSurfaceContext['documentAccess'], 'files' | 'authorizeFile'>
  folderNavigation: Pick<DocumentSurfaceContext['folderNavigation'], 'loaded'>
  documentFiles: Pick<DocumentSurfaceContext['documentFiles'], 'openingFile'>
}

export function DocumentRecoverySurface(options: RecoveryOptions) {
  const { documentActions, fileIndex, appLocale, documentWindowParams, documentRoots, documentAccess, folderNavigation, documentFiles, loadDocumentEntry, completeDraftRecovery, flushPendingEditorContentRef, flushPendingRawContentRef } = options

  const adoptCopy = (draft: DocumentDraft, entry: NonNullable<Awaited<ReturnType<typeof loadDocumentEntry>>>, content: string) => {
    fileIndex.addEntry(entry)
    flushPendingEditorContentRef.current?.(draft.path)
    flushPendingRawContentRef.current?.(draft.path)
    if (completeDraftRecovery(draft)) documentActions.adoptRecoveryCopy(draft, entry, content)
  }
  return (<DocumentRecoveryDialog roots={documentRoots.paths} files={documentAccess.files} ready={folderNavigation.loaded && !fileIndex.isLoading && !documentFiles.openingFile && !documentWindowParams}
          locale={appLocale}
          read={path => {
            const args = { path, documentRootPath: documentRootForPath(path, documentRoots.paths) }
            return isTauri() ? invoke<string>('read_document_source', args) : mockInvoke<string>('read_document_source', args)
          }}
          recover={async draft => {
            let recoveredContent = draft.content
            const path = await recoverDocumentDraft(draft, async (path, content) => {
              await documentAccess.authorizeFile(path)
              recoveredContent = await prepareRecoveredDraftSource(draft.path, path, content)
              const args = { path, content: recoveredContent, documentRootPath: documentRootForPath(path, documentRoots.paths) }
              if (isTauri()) await invoke('create_document_source', args)
              else await mockInvoke('create_document_source', args)
            })
            const entry = await loadDocumentEntry(path)
            if (entry) adoptCopy(draft, entry, recoveredContent)
          }} />)
}
