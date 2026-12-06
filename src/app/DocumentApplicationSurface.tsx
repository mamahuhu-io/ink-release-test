import { DocumentRenameDialog } from '../components/document-chrome/DocumentRenameDialog'
import { DocumentStartupScreen } from './DocumentStartupScreen'
import { StartupShellFallback } from '../components/StartupShellFallback'
import { AppPreferencesProvider } from '../hooks/useAppPreferences'
import { DocumentActionOverlays } from './DocumentActionOverlays'
import { DocumentEditorPane } from './DocumentEditorPane'
import { DocumentGitDialogs } from './DocumentGitDialogs'
import { DocumentHistoryPane } from './DocumentHistoryPane'
import { DocumentRecoverySurface } from './DocumentRecoverySurface'
import { DocumentSearchOverlays } from './DocumentSearchOverlays'
import { DocumentSettingsDialogs } from './DocumentSettingsDialogs'
import { DocumentSidebarPane } from './DocumentSidebarPane'
import { DocumentStatusArea } from './DocumentStatusArea'
import type { DocumentApplicationOptions } from './documentSurfaceTypes'
import { useDocumentAiSurface } from './useDocumentAiSurface'

export function DocumentApplicationSurface(options: DocumentApplicationOptions) {
  const { activeTab, appLocale, isStartupLoading, shouldShowStartupScreen, isChangesSelection, selectedChangesModifiedFiles, gitSurfaces, dateDisplayFormat, menuRenameEntry, setMenuRenameEntry, handleDocumentFilenameRename } = options
  const ai = useDocumentAiSurface(options)
  const context = { ...options, ...ai, documentListModifiedFiles: isChangesSelection ? selectedChangesModifiedFiles : undefined, documentListModifiedFilesError: isChangesSelection ? gitSurfaces.changesModifiedFilesError : null }
  if (!options.draftWorkspace?.active) {
  if (isStartupLoading && !activeTab) {
    return <StartupShellFallback />
  }
  if (shouldShowStartupScreen) {
    return (
      <DocumentStartupScreen {...options} />
    )
  }

  }
  return (
    <AppPreferencesProvider appLocale={appLocale} dateDisplayFormat={dateDisplayFormat}>
      <DocumentRenameDialog entry={menuRenameEntry} locale={appLocale} onClose={() => setMenuRenameEntry(null)}
        onRename={stem => menuRenameEntry ? handleDocumentFilenameRename(menuRenameEntry.path, stem) : undefined} />
      <div className="app-shell">
        <div className="app">
          <DocumentSidebarPane {...context} />
          <DocumentHistoryPane {...context} />
          <DocumentEditorPane {...context} />
        </div>
        <DocumentStatusArea {...context} />
        <DocumentActionOverlays {...context} />


        <DocumentRecoverySurface {...context} />
        <DocumentSearchOverlays {...context} />

        <DocumentGitDialogs {...context} />

        <DocumentSettingsDialogs {...context} />
      </div>
    </AppPreferencesProvider>
  )
}
