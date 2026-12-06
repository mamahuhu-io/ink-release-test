import { SearchPanel } from '../components/LazyAppSurfaces'
import { DocumentRetargetingDialogs } from '../components/document-retargeting/DocumentRetargetingDialogs'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentSearchOverlays(options: DocumentSurfaceContext) {
  const { appLocale, dialogs, resolvedPath, visibleEntries, documentActions, documentRetargetingUi } = options
  return (<>
<SearchPanel locale={appLocale} open={dialogs.showSearch} documentRootPath={resolvedPath} entries={visibleEntries} onSelectDocument={documentActions.handleSelectDocument} onClose={dialogs.closeSearch} />
<DocumentRetargetingDialogs
          locale={appLocale}
          dialogState={documentRetargetingUi.dialogState}
          dialogEntry={documentRetargetingUi.dialogEntry}
          folderOptions={documentRetargetingUi.folderOptions}
          onClose={documentRetargetingUi.closeDialog}
          onSelectFolder={documentRetargetingUi.selectFolder}
        />
  </>)
}
