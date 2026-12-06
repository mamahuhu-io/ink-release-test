import { DocumentList } from '../components/DocumentList'
import { PulseView } from '../components/PulseView'
import { ResizeHandle } from '../components/ResizeHandle'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentHistoryPane(options: DocumentSurfaceContext) {
  const { effectiveSelection, layout, documentListVisible, aiActivity } = options

  return (<>
          {documentListVisible && effectiveSelection.kind === 'filter' && (effectiveSelection.filter === 'changes' || effectiveSelection.filter === 'pulse') && (
            <>
              <div className={`app__document-list${aiActivity.highlightElement === 'documentlist' ? ' ai-highlight' : ''}`} style={{ width: layout.documentListWidth }}>
                {effectiveSelection.kind === 'filter' && effectiveSelection.filter === 'pulse' ? (
                  <DocumentHistoryFeed {...options} />
                ) : (
                  <DocumentChangeList {...options} />
                )}
              </div>
              <ResizeHandle onResize={layout.handleDocumentListResize} />
            </>
          )}

</>)
}

export function DocumentHistoryFeed(options: DocumentSurfaceContext) {
  const { appLocale, gitSurfaces, sidebarVisible, handlePulseOpenDocument, gitHistoryRefreshKey, handleSetViewMode, gitRepositories } = options

  return (<PulseView repositoryRootPath={gitSurfaces.historyRepositoryPath} onOpenDocument={handlePulseOpenDocument} refreshKey={gitHistoryRefreshKey} sidebarCollapsed={!sidebarVisible} onExpandSidebar={() => handleSetViewMode('all')} repositories={gitRepositories} selectedRepositoryPath={gitSurfaces.historyRepositoryPath} onRepositoryChange={gitSurfaces.setHistoryRepositoryPath} locale={appLocale} />)
}

export function DocumentChangeList(options: DocumentSurfaceContext) {
  const { activeTab, allDocumentsFileVisibility, effectiveSelection, visibleEntries, documentActions, fileIndex, appLocale, gitSurfaces, handleDocumentFilenameRename, sidebarVisible, deleteActions, fileActions, isDocumentContentLoading, gitRepositories, handleReplaceActiveTabWithQueuedDiff, handleOpenEntryInNewWindow, handleExportDocumentPdfFromList,  documentGitUrls, handleDiscardFile, handleOpenDeletedDocument, documentRootPreferences, handleUpdateAllDocumentsDocumentListProperties, visibleDocumentsRef, multiSelectionCommandRef, documentListModifiedFiles, documentListModifiedFilesError } = options

  return (<DocumentList entries={visibleEntries} selection={effectiveSelection} selectedDocument={activeTab?.entry ?? null} loading={isDocumentContentLoading} modifiedFiles={documentListModifiedFiles} modifiedFilesError={documentListModifiedFilesError} gitRepositories={gitRepositories} selectedGitRepositoryPath={gitSurfaces.changesRepositoryPath} onGitRepositoryChange={gitSurfaces.setChangesRepositoryPath} getDocumentStatus={fileIndex.getDocumentStatus} sidebarCollapsed={!sidebarVisible} onSelectDocument={documentActions.handleSelectDocument} onReplaceActiveTab={handleReplaceActiveTabWithQueuedDiff} onCreateDocument={documentActions.handleCreateDocumentImmediate} onBulkDeletePermanently={deleteActions.handleBulkDeletePermanently} onOpenInNewWindow={handleOpenEntryInNewWindow} onRenameFilename={handleDocumentFilenameRename} onExportPdf={handleExportDocumentPdfFromList} onRevealFile={fileActions.revealFile} onCopyFilePath={fileActions.copyFilePath} canCopyGitUrl={documentGitUrls.canCopyEntryGitUrl} onCopyGitUrl={documentGitUrls.copyEntryGitUrl} onDiscardFile={handleDiscardFile} onOpenDeletedDocument={handleOpenDeletedDocument} allDocumentsDocumentListProperties={documentRootPreferences.allNotes?.documentListProperties ?? null} onUpdateAllDocumentsDocumentListProperties={handleUpdateAllDocumentsDocumentListProperties} visibleDocumentsRef={visibleDocumentsRef} allDocumentsFileVisibility={allDocumentsFileVisibility} multiSelectionCommandRef={multiSelectionCommandRef} locale={appLocale} />)
}
