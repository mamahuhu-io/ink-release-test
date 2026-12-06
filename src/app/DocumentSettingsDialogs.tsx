import { CloneRepositoryDialog } from '../components/CloneRepositoryDialog'
import { ConfirmDeleteDialog } from '../components/ConfirmDeleteDialog'
import { FeedbackDialog, McpSetupDialog, SettingsPanel } from '../components/LazyAppSurfaces'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentSettingsDialogs(options: DocumentSurfaceContext) {
  const { saveSettings, settings, aiAgentsStatus, appLocale, mcpSetupDialog, folderNavigation, deleteActions, resolvedPath, folderActions, dialogs, settingsInitialSectionId, systemLocale, gitRepoState, showFeedback, closeFeedback } = options

  return (<>
        <SettingsPanel open={dialogs.showSettings} initialSectionId={settingsInitialSectionId} settings={settings} aiAgentsStatus={aiAgentsStatus} locale={appLocale} systemLocale={systemLocale} hasGitRepository={gitRepoState !== 'missing'} documentRootPath={resolvedPath} onSave={saveSettings} onCopyMcpConfig={mcpSetupDialog.copyManualConfig} onClose={dialogs.closeSettings} />
        <FeedbackDialog open={showFeedback} onClose={closeFeedback} locale={appLocale} />
        <McpSetupDialog open={mcpSetupDialog.open} status={mcpSetupDialog.status} busyAction={mcpSetupDialog.busyAction} manualConfigSnippet={mcpSetupDialog.manualConfigSnippet} opencodeManualConfigSnippet={mcpSetupDialog.opencodeManualConfigSnippet} manualConfigLoading={mcpSetupDialog.manualConfigLoading} manualConfigError={mcpSetupDialog.manualConfigError} locale={appLocale} onClose={mcpSetupDialog.closeDialog} onConnect={mcpSetupDialog.connect} onCopyManualConfig={mcpSetupDialog.copyManualConfig} onCopyOpenCodeManualConfig={mcpSetupDialog.copyOpenCodeManualConfig} onDisconnect={mcpSetupDialog.disconnect} onLoadManualConfig={mcpSetupDialog.loadManualConfig} />
        <CloneRepositoryDialog key={dialogs.showCloneRepository ? 'clone-open' : 'clone-closed'} open={dialogs.showCloneRepository} onClose={dialogs.closeCloneRepository} locale={appLocale} onRepositoryCloned={(path, label) => { void folderNavigation.registerFolder(path, label).catch(() => {}) }} />
        {deleteActions.confirmDelete && (
          <ConfirmDeleteDialog
            open={true}
            title={deleteActions.confirmDelete.title}
            message={deleteActions.confirmDelete.message}
            confirmLabel={deleteActions.confirmDelete.confirmLabel}
            onConfirm={deleteActions.confirmDelete.onConfirm}
            onCancel={() => deleteActions.setConfirmDelete(null)}
          />
        )}
        {folderActions.confirmDeleteFolder && (
          <ConfirmDeleteDialog
            open={true}
            title={folderActions.confirmDeleteFolder.title}
            message={folderActions.confirmDeleteFolder.message}
            locale={appLocale}
            confirmLabel={folderActions.confirmDeleteFolder.confirmLabel}
            onConfirm={folderActions.confirmDeleteSelectedFolder}
            onCancel={folderActions.cancelDeleteFolder}
          />
        )}
</>)
}
