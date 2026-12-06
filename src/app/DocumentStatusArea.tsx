import { AiWorkspaceFloatingButton } from '../components/AiWorkspaceFloatingButton'
import { RenameDetectedBanner } from '../components/RenameDetectedBanner'
import { StatusBar } from '../components/StatusBar'
import { UpdateBanner } from '../components/UpdateBanner'
import { INK_DOCS_URL } from '../constants/feedback'
import documentEdition from '../shared/documentEdition.json'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentStatusArea(options: DocumentSurfaceContext) {
  const { settingsLoaded, aiFeaturesEnabled, visibleEntries, fileIndex, appLocale, networkStatus, mcpSetupDialog, folderNavigation, gitSurfaces, handleSetSelection, resolvedPath, isDocumentContentLoading, gitRepositories, conflictFlow, updateStatus, updateActions, detectedRenames, handleUpdateWikilinks, handleDismissRenames, gitModifiedCount, handleOpenSettings, openFeedback, openDocs, dialogs, handleCommitPush, commitFlow, gitFeaturesEnabled, openGitSetupDialog, hasGitRepository, autoSync, handlePullSelectedRepository, handlePullAndPushSelectedRepository, zoom, documentThemeMode, handleToggleThemeMode, buildNumber, handleCheckForUpdates } = options

  return (<>
        <UpdateBanner status={updateStatus} actions={updateActions} locale={appLocale} />
        <RenameDetectedBanner renames={detectedRenames} onUpdate={handleUpdateWikilinks} onDismiss={handleDismissRenames} />
        <StatusBar documentCount={visibleEntries.length} modifiedCount={gitModifiedCount} documentRootPath={resolvedPath} recentFolders={folderNavigation.recentFolders} onSelectFolder={folderNavigation.selectFolder} onOpenSettings={handleOpenSettings} onOpenFeedback={openFeedback} onOpenDocs={INK_DOCS_URL ? openDocs : undefined} onOpenFolder={folderNavigation.openFolder} onCreateFolder={folderNavigation.createFolder} onCloneRepository={dialogs.openCloneRepository} onClickPending={() => handleSetSelection({ kind: 'filter', filter: 'changes' })} onClickPulse={() => handleSetSelection({ kind: 'filter', filter: 'pulse' })} onCommitPush={handleCommitPush} commitActionPending={commitFlow.isOpeningCommitDialog} gitFeaturesEnabled={gitFeaturesEnabled} onInitializeGit={openGitSetupDialog} isOffline={networkStatus.isOffline} hasGitRepository={hasGitRepository} isFolderReloading={fileIndex.isReloading || isDocumentContentLoading} syncStatus={autoSync.syncStatus} lastSyncTime={autoSync.lastSyncTime} conflictCount={autoSync.conflictFiles.length} remoteStatus={autoSync.remoteStatus} repositories={gitRepositories} selectedRepositoryPath={gitSurfaces.syncRepositoryPath} onRepositoryChange={gitSurfaces.setSyncRepositoryPath} onTriggerSync={handlePullSelectedRepository} onPullAndPush={handlePullAndPushSelectedRepository} onOpenConflictResolver={conflictFlow.handleOpenConflictResolver} zoomLevel={zoom.zoomLevel} themeMode={documentThemeMode} onZoomReset={zoom.zoomReset} onToggleThemeMode={settingsLoaded ? handleToggleThemeMode : undefined} buildNumber={buildNumber} onCheckForUpdates={documentEdition.updatesEnabled ? handleCheckForUpdates : undefined} aiFeaturesEnabled={aiFeaturesEnabled} mcpStatus={mcpSetupDialog.status} onInstallMcp={mcpSetupDialog.openDialog} locale={appLocale} />
<DocumentAiLauncher {...options} />

</>)
}
export function DocumentAiLauncher(options: DocumentSurfaceContext) {
  const { aiFeaturesEnabled, settings, effectiveShowAIChat, aiAgentsStatus, appLocale, handleToggleAiWorkspace, updateStatus } = options

  return (<>
        {aiFeaturesEnabled && !effectiveShowAIChat ? (
          <AiWorkspaceFloatingButton
            statuses={aiAgentsStatus}
            defaultTarget={settings.default_ai_target ?? undefined}
            providers={settings.ai_model_providers ?? []}
            locale={appLocale}
            updateBannerVisible={updateStatus.state !== 'idle' && updateStatus.state !== 'error'}
            onOpen={handleToggleAiWorkspace}
          />
        ) : null}

</>)
}
