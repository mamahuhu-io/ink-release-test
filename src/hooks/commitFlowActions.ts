import { useCallback, useEffect, type MutableRefObject } from 'react';
import { trackEvent } from '../lib/telemetry';
import { trackCommitMessageGenerated } from '../lib/productAnalytics';
import { generateCommitMessageDraft } from '../utils/commitMessageDraft';
import { commitModeFromRemoteStatus, loadFileDiff, executeCommitAction, commitToastMessage, errorMessage, formatCommitFailureToast, checkpointDocumentRootPaths, finalizeCheckpoint, runSingleRepositoryCheckpoint, runMultipleRepositoryCheckpoint } from './commitFlowOperations'
import type { CommitMode, AutomaticCheckpointOptions, CommitFlowConfig, CommitMessageDraftActionConfig, Translator } from './commitFlowOperations'
import type { useCommitFlowState } from './commitFlowState'

function useAutomaticCheckpointAction(
      options: CommitFlowConfig & {
        checkpointInFlightRef: MutableRefObject<boolean>
        t: Translator
      },
    ) {
      const { aiFeaturesEnabled, autoGitAiCommitMessagesEnabled, commitMessageTarget, commitMessageTargetReady, checkpointInFlightRef, savePending, loadModifiedFiles, loadModifiedFilesForDocumentRootPath, resolveRemoteStatusForDocumentRootPath, setToastMessage, onPushRejected, automaticDocumentRootPaths, documentRootPath, t } = options
  return useCallback(
    async ({ savePendingBeforeCommit = false }: AutomaticCheckpointOptions = {}): Promise<boolean> => {
    if (checkpointInFlightRef.current) return false
    checkpointInFlightRef.current = true

    try {
      if (savePendingBeforeCommit) {
        await savePending()
      }

        const targetDocumentRootPaths = checkpointDocumentRootPaths({
          automaticDocumentRootPaths,
          documentRootPath,
        })
      const runConfig = {
        aiFeaturesEnabled,
        autoGitAiCommitMessagesEnabled,
        commitMessageTarget,
        commitMessageTargetReady,
        loadModifiedFiles,
        loadModifiedFilesForDocumentRootPath,
        onPushRejected,
        resolveRemoteStatusForDocumentRootPath,
        setToastMessage,
        documentRootPath,
      }
      return await (targetDocumentRootPaths.length === 1
        ? runSingleRepositoryCheckpoint(targetDocumentRootPaths[0], runConfig)
        : runMultipleRepositoryCheckpoint(targetDocumentRootPaths, runConfig, t))
    } catch (err) {
      console.error('Commit failed:', err)
      setToastMessage(formatCommitFailureToast(err, t))
      return true
    } finally {
      checkpointInFlightRef.current = false
    }
    },
    [
    automaticDocumentRootPaths,
    aiFeaturesEnabled,
    autoGitAiCommitMessagesEnabled,
    checkpointInFlightRef,
    commitMessageTarget,
    commitMessageTargetReady,
    loadModifiedFiles,
    loadModifiedFilesForDocumentRootPath,
    onPushRejected,
    resolveRemoteStatusForDocumentRootPath,
    savePending,
    setToastMessage,
    t,
    documentRootPath,
    ],
  )
}

function useManualCommitPushAction(
  options: Pick<
  CommitFlowConfig,
  | 'savePending'
  | 'loadModifiedFiles'
  | 'resolveRemoteStatusForDocumentRootPath'
  | 'setToastMessage'
  | 'onPushRejected'
  | 'manualDocumentRootPath'
  | 'documentRootPath'
> & {
  checkpointInFlightRef: MutableRefObject<boolean>
  setShowCommitDialog: (open: boolean) => void
  t: Translator
  },
) {
  const { checkpointInFlightRef, savePending, loadModifiedFiles, resolveRemoteStatusForDocumentRootPath, setToastMessage, onPushRejected, manualDocumentRootPath, documentRootPath, setShowCommitDialog, t } = options
  return useCallback(
    async (message: string) => {
    setShowCommitDialog(false)
    if (checkpointInFlightRef.current) return
    checkpointInFlightRef.current = true

    try {
      await savePending()
      const targetDocumentRootPath = manualDocumentRootPath || documentRootPath
      const remoteStatus = await resolveRemoteStatusForDocumentRootPath(targetDocumentRootPath)
      const result = await executeCommitAction({
        documentRootPath: targetDocumentRootPath,
        message,
        commitMode: commitModeFromRemoteStatus(remoteStatus),
      })

      trackEvent('commit_made')
      await finalizeCheckpoint({
        result,
        toastMessage: commitToastMessage(result),
        loadModifiedFiles,
        resolveRemoteStatusForDocumentRootPath,
        setToastMessage,
        onPushRejected,
        documentRootPaths: [targetDocumentRootPath],
      })
    } catch (err) {
      console.error('Commit failed:', err)
      setToastMessage(formatCommitFailureToast(err, t))
    } finally {
      checkpointInFlightRef.current = false
    }
    },
    [
    checkpointInFlightRef,
    loadModifiedFiles,
    manualDocumentRootPath,
    onPushRejected,
    resolveRemoteStatusForDocumentRootPath,
    savePending,
    setShowCommitDialog,
    setToastMessage,
    t,
    documentRootPath,
    ],
  )
}

function draftToastKey(source: 'ai_model' | 'fallback') {
  return source === 'ai_model' ? 'git.commitMessage.generatedAi' : 'git.commitMessage.generatedFallback'
}

async function runCommitMessageDraftAction(options: CommitMessageDraftActionConfig): Promise<string> {
  const { aiFeaturesEnabled, commitMessageGenerationRef, commitMessageTarget, commitMessageTargetReady, loadModifiedFilesForDocumentRootPath, manualDocumentRootPath, savePending, setGeneratedCommitMessage, setGeneratedCommitMessageKey, setGeneratingCommitMessage, setToastMessage, t, documentRootPath } = options
  if (commitMessageGenerationRef.current) return ''
  commitMessageGenerationRef.current = true
  setGeneratingCommitMessage(true)

  try {
    await savePending()
    const targetDocumentRootPath = manualDocumentRootPath || documentRootPath
    const files = await loadModifiedFilesForDocumentRootPath(targetDocumentRootPath, {
      includeStats: true,
    })
    if (files.length === 0) {
      setToastMessage(t('git.commitMessage.noChanges'))
      return ''
    }

    const result = await generateCommitMessageDraft({
      aiFeaturesEnabled,
      files,
      loadFileDiff: (file) =>
        loadFileDiff({
          path: file.path,
          documentRootPath: file.documentRootPath ?? targetDocumentRootPath,
        }),
      target: commitMessageTarget,
      targetReady: commitMessageTargetReady,
    })
    if (!result.message) {
      setToastMessage(t('git.commitMessage.noChanges'))
      return ''
    }

    setGeneratedCommitMessage(result.message)
    setGeneratedCommitMessageKey((key) => key + 1)
    trackCommitMessageGenerated({
      aiAttempted: result.aiAttempted,
      fileCount: result.fileCount,
      source: result.source,
    })
    setToastMessage(t(draftToastKey(result.source)))
    return result.message
  } catch (err) {
    console.error('Commit message generation failed:', err)
    setToastMessage(t('git.commitMessage.failed'))
    return ''
  } finally {
    commitMessageGenerationRef.current = false
    setGeneratingCommitMessage(false)
  }
}

function useCommitMessageDraftAction(config: CommitMessageDraftActionConfig) {
  const {
        aiFeaturesEnabled,
        commitMessageGenerationRef,
        commitMessageTarget,
        commitMessageTargetReady,
        loadModifiedFilesForDocumentRootPath,
        manualDocumentRootPath,
        savePending,
        setGeneratedCommitMessage,
        setGeneratedCommitMessageKey,
        setGeneratingCommitMessage,
        setToastMessage,
        t,
        documentRootPath,
      } = config

      return useCallback(
        () =>
          runCommitMessageDraftAction({
        aiFeaturesEnabled,
        commitMessageGenerationRef,
        commitMessageTarget,
        commitMessageTargetReady,
        loadModifiedFilesForDocumentRootPath,
        manualDocumentRootPath,
        savePending,
        setGeneratedCommitMessage,
        setGeneratedCommitMessageKey,
        setGeneratingCommitMessage,
        setToastMessage,
        t,
        documentRootPath,
          }),
        [
        aiFeaturesEnabled,
        commitMessageGenerationRef,
        commitMessageTarget,
        commitMessageTargetReady,
        loadModifiedFilesForDocumentRootPath,
        manualDocumentRootPath,
        savePending,
        setGeneratedCommitMessage,
        setGeneratedCommitMessageKey,
        setGeneratingCommitMessage,
        setToastMessage,
        t,
        documentRootPath,
        ],
      )
    }

function useCommitModeRefresh({
      commitModeDocumentRootPathRef,
      loadAuthorIdentityForDocumentRootPath,
      manualDocumentRootPath,
      resolveRemoteStatusForDocumentRootPath,
      setCommitMode,
      showCommitDialog,
      documentRootPath,
    }: Pick<CommitFlowConfig, 'manualDocumentRootPath' | 'resolveRemoteStatusForDocumentRootPath' | 'documentRootPath'> & {
      commitModeDocumentRootPathRef: MutableRefObject<string | null>
      loadAuthorIdentityForDocumentRootPath: (documentRootPath: string) => void
      setCommitMode: (mode: CommitMode) => void
      showCommitDialog: boolean
    }) {
      useEffect(() => {
        if (!showCommitDialog) return

        let cancelled = false
        const targetDocumentRootPath = manualDocumentRootPath || documentRootPath
        loadAuthorIdentityForDocumentRootPath(targetDocumentRootPath)
        if (commitModeDocumentRootPathRef.current === targetDocumentRootPath) return

        void resolveRemoteStatusForDocumentRootPath(targetDocumentRootPath).then((remoteStatus) => {
          if (cancelled) return
          commitModeDocumentRootPathRef.current = targetDocumentRootPath
          setCommitMode(commitModeFromRemoteStatus(remoteStatus))
        })

        return () => {
          cancelled = true
        }
      }, [
        commitModeDocumentRootPathRef,
        loadAuthorIdentityForDocumentRootPath,
        manualDocumentRootPath,
        resolveRemoteStatusForDocumentRootPath,
        setCommitMode,
        showCommitDialog,
        documentRootPath,
      ])
    }

function useOpenCommitDialog(
      options: Pick<
      CommitFlowConfig,
      | 'loadModifiedFiles'
      | 'manualDocumentRootPath'
      | 'resolveRemoteStatusForDocumentRootPath'
      | 'savePending'
      | 'setToastMessage'
      | 'documentRootPath'
    > & {
      dialogOpeningRef: MutableRefObject<boolean>
      commitModeDocumentRootPathRef: MutableRefObject<string | null>
      loadAuthorIdentityForDocumentRootPath: (documentRootPath: string) => void
      setCommitMode: (mode: CommitMode) => void
      setDialogOpening: (opening: boolean) => void
      setShowCommitDialog: (open: boolean) => void
      },
    ) {
      const { dialogOpeningRef, commitModeDocumentRootPathRef, loadAuthorIdentityForDocumentRootPath, loadModifiedFiles, manualDocumentRootPath, resolveRemoteStatusForDocumentRootPath, savePending, setCommitMode, setDialogOpening, setShowCommitDialog, setToastMessage, documentRootPath } = options
  return useCallback(async () => {
    if (dialogOpeningRef.current) return
    dialogOpeningRef.current = true
    setDialogOpening(true)

    try {
      await savePending()
      await loadModifiedFiles()
      const targetDocumentRootPath = manualDocumentRootPath || documentRootPath
      const remoteStatus = await resolveRemoteStatusForDocumentRootPath(targetDocumentRootPath)
      commitModeDocumentRootPathRef.current = targetDocumentRootPath
      setCommitMode(commitModeFromRemoteStatus(remoteStatus))
      setShowCommitDialog(true)
      loadAuthorIdentityForDocumentRootPath(targetDocumentRootPath)
    } catch (err) {
      console.error('Commit dialog failed:', err)
      setToastMessage(`Commit dialog failed: ${errorMessage(err)}`)
    } finally {
      dialogOpeningRef.current = false
      setDialogOpening(false)
    }
  }, [
    commitModeDocumentRootPathRef,
    dialogOpeningRef,
    loadAuthorIdentityForDocumentRootPath,
    loadModifiedFiles,
    manualDocumentRootPath,
    resolveRemoteStatusForDocumentRootPath,
    savePending,
    setCommitMode,
    setDialogOpening,
    setShowCommitDialog,
    setToastMessage,
    documentRootPath,
  ])
}

export function useCommitFlowActions(options: CommitFlowConfig, state: ReturnType<typeof useCommitFlowState>) {
  const shared = { ...options, ...state }
  const { setShowCommitDialog } = state
  const openCommitDialog = useOpenCommitDialog({ ...shared, setDialogOpening: state.setOpeningCommitDialog })
  const runAutomaticCheckpoint = useAutomaticCheckpointAction(shared)
  const handleCommitPush = useManualCommitPushAction(shared)
  const generateCommitMessageForDialog = useCommitMessageDraftAction(shared)
  const openCommitDialogWithGeneratedMessage = useCallback(async () => {
    await openCommitDialog()
    await generateCommitMessageForDialog()
  }, [generateCommitMessageForDialog, openCommitDialog])
  useCommitModeRefresh(shared)
  const closeCommitDialog = useCallback(() => setShowCommitDialog(false), [setShowCommitDialog])
  return {
    openCommitDialog,
    openCommitDialogWithGeneratedMessage,
    generateCommitMessageForDialog,
    handleCommitPush,
    closeCommitDialog,
    runAutomaticCheckpoint,
  }
}

