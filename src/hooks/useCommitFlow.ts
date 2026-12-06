import type { CommitFlowConfig } from './commitFlowOperations'
import { useCommitFlowState } from './commitFlowState'
import { useCommitFlowActions } from './commitFlowActions'

export type { CommitMode } from './commitFlowOperations'

/** Manages the commit dialog state and the save→commit→push/local flow. */
export function useCommitFlow(options: CommitFlowConfig) {
  const state = useCommitFlowState(options.locale)
  const actions = useCommitFlowActions(options, state)
  return {
    showCommitDialog: state.showCommitDialog,
    commitMode: state.commitMode,
    authorIdentity: state.authorIdentity,
    isOpeningCommitDialog: state.isOpeningCommitDialog,
    generatedCommitMessage: state.generatedCommitMessage,
    generatedCommitMessageKey: state.generatedCommitMessageKey,
    isGeneratingCommitMessage: state.isGeneratingCommitMessage,
    ...actions,
  }
}
