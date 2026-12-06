import { DocumentSidebar as Sidebar } from '../components/DocumentSidebar'
import { ResizeHandle } from '../components/ResizeHandle'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentSidebarPane(options: DocumentSurfaceContext) {
  const { activeTab, effectiveSelection, visibleEntries, documentActions, fileIndex, appLocale, handleDocumentFilenameRename, sidebarVisible, layout, deleteActions, fileActions, handleSetSelection, resolvedPath, handleCreateFolder, folderActions, documentRetargetingUi, handleCollapseSidebar, handleGoBack, handleGoForward, canGoBack, canGoForward, isDocumentContentLoading, documentRootOrder } = options

  return (<>
          {sidebarVisible && (
            <>
              <div className="app__sidebar" style={{ width: layout.sidebarWidth }}>
                <Sidebar activeFilePath={activeTab?.entry.path} onRenameFile={handleDocumentFilenameRename} onDeleteFile={path => deleteActions.handleBulkDeletePermanently([path])} onRevealFile={fileActions.revealFile} onCopyFilePath={fileActions.copyFilePath} entries={visibleEntries} folders={fileIndex.folders} selection={effectiveSelection} onSelect={handleSetSelection} onSelectDocument={documentActions.handleSelectDocument} onCreateDocument={() => documentActions.handleCreateDocumentImmediate({ creationPath: 'sidebar' })} onCreateFolder={handleCreateFolder} onRenameFolder={folderActions.renameFolder} onDeleteFolder={folderActions.requestDeleteFolder} folderFileActions={fileActions.folderActions} renamingFolderPath={folderActions.renamingFolderPath} onStartRenameFolder={folderActions.startFolderRename} onCancelRenameFolder={folderActions.cancelFolderRename} onCanDropDocumentOnFolder={documentRetargetingUi.canDropDocumentOnFolder} onMoveDocumentToFolder={documentRetargetingUi.moveIntoFolder} onCollapse={handleCollapseSidebar} onGoBack={handleGoBack} onGoForward={handleGoForward} canGoBack={canGoBack} canGoForward={canGoForward} locale={appLocale} loading={isDocumentContentLoading} documentRootPath={resolvedPath} workspaceOrder={documentRootOrder} />
              </div>
              <ResizeHandle onResize={layout.handleSidebarResize} />
            </>
          )}

</>)
}
