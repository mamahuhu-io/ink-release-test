import { ConflictResolverModal } from '../components/ConflictResolverModal'
import { CommitDialog } from '../components/LazyAppSurfaces'
import type { DocumentSurfaceContext } from './documentSurfaceTypes'

export function DocumentGitDialogs(options: DocumentSurfaceContext) {
  const { appLocale, gitSurfaces, gitRepositories, conflictFlow, dialogs, commitFlow, commitModifiedFiles, suggestedCommitMessage, conflictResolver } = options

  return (<>
<CommitDialog
          open={commitFlow.showCommitDialog}
          modifiedCount={commitModifiedFiles.length}
          commitMode={commitFlow.commitMode}
          authorIdentity={commitFlow.authorIdentity}
          locale={appLocale}
          repositories={gitRepositories}
          selectedRepositoryPath={gitSurfaces.commitRepositoryPath}
          generatedMessage={commitFlow.generatedCommitMessage}
          generatedMessageKey={commitFlow.generatedCommitMessageKey}
          isGeneratingMessage={commitFlow.isGeneratingCommitMessage}
          suggestedMessage={suggestedCommitMessage}
          onGenerateMessage={commitFlow.generateCommitMessageForDialog}
          onRepositoryChange={gitSurfaces.setCommitRepositoryPath}
          onCommit={commitFlow.handleCommitPush}
          onClose={commitFlow.closeCommitDialog}
        />
<ConflictResolverModal
          open={dialogs.showConflictResolver}
          fileStates={conflictResolver.fileStates}
          allResolved={conflictResolver.allResolved}
          committing={conflictResolver.committing}
          error={conflictResolver.error}
          onResolveFile={conflictResolver.resolveFile}
          onOpenInEditor={conflictResolver.openInEditor}
          onCommit={conflictResolver.commitResolution}
          onClose={conflictFlow.handleCloseConflictResolver}
        />
</>)
}
