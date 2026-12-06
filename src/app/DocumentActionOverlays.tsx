import { CommandPalette } from '../components/CommandPalette'
import { DeleteProgressNotice } from '../components/DeleteProgressNotice'
import { GitSetupDialog } from '../components/GitSetupDialog'
import { QuickOpenPalette } from '../components/QuickOpenPalette'
import { Toast } from '../components/Toast'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentActionOverlays(options: DocumentSurfaceContext) {
  const { aiFeaturesEnabled, visibleEntries, documentActions, fileIndex, setToastMessage, appLocale, toastMessage, deleteActions, dialogs, gitFeaturesEnabled, shouldShowGitSetupDialog, handleInitGitRepo, dismissGitSetupDialog, neverForDocumentRootGitSetupDialog, commands, quickPromptTargetReady, quickPromptTarget } = options

  return (<>
<GitSetupDialog locale={appLocale} open={gitFeaturesEnabled && shouldShowGitSetupDialog} onInitGit={handleInitGitRepo} onDismiss={dismissGitSetupDialog} onNeverForFolder={neverForDocumentRootGitSetupDialog} />
<DeleteProgressNotice count={deleteActions.pendingDeleteCount} locale={appLocale} />
<Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
<QuickOpenPalette open={dialogs.showQuickOpen} entries={visibleEntries} isLoading={fileIndex.isLoading} onSelect={documentActions.handleSelectDocument} onCreateDocument={(title) => documentActions.handleCreateDocument(title, 'quick_open')} onClose={dialogs.closeQuickOpen} locale={appLocale} />
<CommandPalette
          open={dialogs.showCommandPalette}
          commands={commands}
          entries={visibleEntries}
          aiAgentReady={quickPromptTargetReady}
          aiAgentLabel={quickPromptTarget.label}
          aiModeEnabled={aiFeaturesEnabled}
          aiPromptTargetId={quickPromptTarget.id}
          locale={appLocale}
          onClose={dialogs.closeCommandPalette}
        />

</>)
}
