import type { RefObject } from 'react'
import type { LoadModifiedFilesOptions } from '../hooks/useGitRepositories'
import type { GitRemoteStatus, ModifiedFile } from '../types'
import { useCallback, useEffect, useMemo } from 'react'
import { useAutoGit } from '../hooks/useAutoGit'
import { useAutoGitWork } from '../hooks/useAutoGitWork'
import { useCommitFlow } from '../hooks/useCommitFlow'
import { useDeleteActions } from '../hooks/useDeleteActions'
import { useGitFileWorkflows } from '../hooks/useGitFileWorkflows'
import { useGitHistory } from '../hooks/useGitHistory'
import type { useDocumentActions } from '../hooks/useDocumentActions'
import type { AiTarget } from '../lib/aiTargets'
import { translate } from '../lib/i18n'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { activeDocumentRootModifiedFiles, mergeModifiedFiles } from '../utils/appOrchestration'
import { triggerCommitEntryAction } from '../utils/commitEntryAction'
import { generateCommitMessage } from '../utils/commitMessage'
import { saveDocumentDraft } from '../utils/documentDrafts'
import { documentRootPathForEntry } from '../utils/workspaces'
import type { useDocumentExternalChanges } from './useDocumentExternalChanges'
import type { useDocumentFileOperations } from './useDocumentFileOperations'
import type { useDocumentNavigationContext } from './useDocumentNavigation'

type Options = Pick<ReturnType<typeof useDocumentNavigationContext>, 'gitSurfaces' | 'fileIndex' | 'resolvedPath' | 'gitFeaturesEnabled' | 'effectiveSelection' | 'setToastMessage' | 'visibleEntries' | 'aiFeaturesEnabled' | 'settings' | 'automaticGitEnabled' | 'activeGitRepositoryPaths' | 'appLocale' | 'gitRepoState' | 'isChangesSelection' | 'layout' | 'effectiveShowAIChat' | 'gitHistoryRefreshKey'> &
Pick<ReturnType<typeof useDocumentExternalChanges>, 'entriesByPath' | 'autoSync'> &
Pick<ReturnType<typeof useDocumentFileOperations>, 'appSave'> &
{
  documentActions: Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>
  loadModifiedFilesForRepository: (documentRootPath: string, options?: LoadModifiedFilesOptions) => Promise<ModifiedFile[]>
  quickPromptTarget: AiTarget
  quickPromptTargetReady: boolean
  refreshGitModifiedFiles: () => Promise<void>
  refreshRemoteStatusForRepository: (documentRootPath: string) => Promise<GitRemoteStatus | null>
  flushPendingEditorContentRef: RefObject<((path: string) => void) | null>
  flushPendingRawContentRef: RefObject<((path: string) => void) | null>
}

export function useDocumentGitWorkflows(options: Options) {
  const { gitSurfaces, fileIndex, resolvedPath, gitFeaturesEnabled, documentActions, effectiveSelection, entriesByPath, loadModifiedFilesForRepository, setToastMessage, visibleEntries, aiFeaturesEnabled, settings, quickPromptTarget, quickPromptTargetReady, appSave, refreshGitModifiedFiles, refreshRemoteStatusForRepository, autoSync, automaticGitEnabled, activeGitRepositoryPaths, appLocale, gitRepoState, isChangesSelection, flushPendingEditorContentRef, flushPendingRawContentRef, layout, effectiveShowAIChat, gitHistoryRefreshKey } = options
  const { commitModifiedFiles, allGitModifiedFiles, changesRepositoryPath, loadGitHistoryForPath, activeDeletedFile, handleDiscardFile, gitModifiedCount, activeDocumentModified, selectedChangesModifiedFiles, handlePulseOpenDocument, handleReplaceActiveTabWithQueuedDiff, handleOpenDeletedDocument, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled } = useDocumentGitFiles({ gitSurfaces, fileIndex, resolvedPath, gitFeaturesEnabled, documentActions, effectiveSelection, entriesByPath, loadModifiedFilesForRepository, setToastMessage, visibleEntries })
  const { hasGitRepository, commitFlow, suggestedCommitMessage } = useDocumentCommitFlow({ aiFeaturesEnabled, settings, quickPromptTarget, quickPromptTargetReady, appSave, refreshGitModifiedFiles, loadModifiedFilesForRepository, refreshRemoteStatusForRepository, setToastMessage, autoSync, automaticGitEnabled, activeGitRepositoryPaths, appLocale, gitSurfaces, resolvedPath, commitModifiedFiles, gitFeaturesEnabled, gitRepoState })
  const {
    activitySignature: autoGitActivitySignature,
    hasPendingWork: autoGitHasPendingWork,
  } = useAutoGitWork({
    activeRemoteStatus: autoSync.remoteStatus,
    activeDocumentRootPath: resolvedPath,
    modifiedFiles: allGitModifiedFiles,
    repositoryPaths: activeGitRepositoryPaths,
    remoteStatusForRepository: gitSurfaces.remoteStatusForRepository,
  })
  const autoGit = useAutoGit({
    enabled: automaticGitEnabled && settings.autogit_enabled === true,
    idleThresholdSeconds: settings.autogit_idle_threshold_seconds ?? 90,
    inactiveThresholdSeconds: settings.autogit_inactive_threshold_seconds ?? 30,
    hasGitRepository,
    hasPendingChanges: autoGitHasPendingWork,
    hasUnsavedChanges: fileIndex.unsavedPaths.size > 0,
    onCheckpoint: () => commitFlow.runAutomaticCheckpoint(),
  })
  const recordAutoGitActivity = autoGit.recordActivity
  const openCommitDialog = commitFlow.openCommitDialog
  const runAutomaticCheckpoint = commitFlow.runAutomaticCheckpoint
  const handleAppContentChange = appSave.handleContentChange
  const handleAppSave = appSave.handleSave
  const loadModifiedFiles = refreshGitModifiedFiles
  const triggerSync = autoSync.triggerSync
  const pullAndPush = autoSync.pullAndPush

  useEffect(() => {
    if (!gitFeaturesEnabled) return
    if (!isChangesSelection) return
    void loadModifiedFilesForRepository(changesRepositoryPath, { includeStats: true })
  }, [changesRepositoryPath, gitFeaturesEnabled, isChangesSelection, loadModifiedFilesForRepository])

  useEffect(() => {
    if (autoGitActivitySignature.length === 0) return
    recordAutoGitActivity()
  }, [autoGitActivitySignature, recordAutoGitActivity])

  const handleCommitPush = useCallback(() => {
    if (!gitFeaturesEnabled) return
    triggerCommitEntryAction({
      autoGitEnabled: settings.autogit_enabled === true,
      openCommitDialog,
      runAutomaticCheckpoint,
    })
  }, [gitFeaturesEnabled, openCommitDialog, runAutomaticCheckpoint, settings.autogit_enabled])
  const handlePullRepository = useCallback((targetRepositoryPath: string) => {
    if (!gitFeaturesEnabled) return
    triggerSync(targetRepositoryPath)
  }, [gitFeaturesEnabled, triggerSync])
  const handlePullSelectedRepository = useCallback(() => {
    if (!gitFeaturesEnabled) return
    triggerSync()
  }, [gitFeaturesEnabled, triggerSync])
  const handlePullAndPushSelectedRepository = useCallback(() => {
    pullAndPush()
  }, [pullAndPush])

  const handleTrackedContentChange = useCallback((path: string, content: string) => {
    try { saveDocumentDraft(path, content) }
    catch { setToastMessage(translate(appLocale, 'document.recovery.unavailable')) }
    recordAutoGitActivity()
    handleAppContentChange(path, content)
  }, [appLocale, handleAppContentChange, recordAutoGitActivity, setToastMessage])

  const handleTrackedSave = useCallback(async (...args: Parameters<typeof handleAppSave>) => {
    if (documentActions.activeTabPath) {
      flushPendingEditorContentRef.current?.(documentActions.activeTabPath)
      flushPendingRawContentRef.current?.(documentActions.activeTabPath)
    }
    const result = await handleAppSave(...args)
    const activeTab = documentActions.activeTabPath
      ? documentActions.tabs.find((tab) => tab.entry.path === documentActions.activeTabPath)
      : null
    if (activeTab) {
      await loadModifiedFilesForRepository(documentRootPathForEntry(activeTab.entry, resolvedPath), {
        includeStats: isChangesSelection,
      })
    }
    recordAutoGitActivity()
    return result
  }, [
    flushPendingEditorContentRef,
    flushPendingRawContentRef,
    handleAppSave,
    isChangesSelection,
    loadModifiedFilesForRepository,
    documentActions.activeTabPath,
    documentActions.tabs,
    recordAutoGitActivity,
    resolvedPath,
  ])

  const seedAutoGitSavedChange = useCallback(async () => {
    if (isTauri()) {
      throw new Error('seedAutoGitSavedChange is only available in browser smoke tests')
    }

    const activePath = documentActions.activeTabPath
    const activeTab = activePath
      ? documentActions.tabs.find((tab) => tab.entry.path === activePath)
      : null

    if (!activePath || !activeTab) {
      throw new Error('No active document is available for the AutoGit test bridge')
    }

    const saveDocumentContent = window.__mockHandlers?.save_document_source
    const activeDocumentRootPath = documentRootPathForEntry(activeTab.entry, resolvedPath)
    if (typeof saveDocumentContent === 'function') {
      await Promise.resolve(saveDocumentContent({ path: activePath, content: activeTab.content, documentRootPath: activeDocumentRootPath }))
    } else {
      await mockInvoke('save_document_source', { path: activePath, content: activeTab.content, documentRootPath: activeDocumentRootPath })
    }

    await loadModifiedFiles()
    recordAutoGitActivity()
  }, [loadModifiedFiles, documentActions.activeTabPath, documentActions.tabs, recordAutoGitActivity, resolvedPath])

  useEffect(() => {
    window.__inkTest = {
      ...window.__inkTest,
      activeTabPath: documentActions.activeTabPath,
      seedAutoGitSavedChange,
    }

    return () => {
      if (window.__inkTest?.seedAutoGitSavedChange === seedAutoGitSavedChange) {
        delete window.__inkTest.seedAutoGitSavedChange
      }
    }
  }, [documentActions.activeTabPath, seedAutoGitSavedChange])

  const resolveDocumentRootPathForDocumentPath = useCallback((path: string) => {
    const entry = fileIndex.entries.find((candidate) => candidate.path === path)
    return entry ? documentRootPathForEntry(entry, resolvedPath) : resolvedPath
  }, [resolvedPath, fileIndex.entries])

  const deleteActions = useDeleteActions({
    locale: appLocale,
    onDeselectDocument: documentActions.removeTab,
    removeEntry: fileIndex.removeEntry,
    removeEntries: fileIndex.removeEntries,
    resolveDocumentRootPathForPath: resolveDocumentRootPathForDocumentPath,
    refreshModifiedFiles: refreshGitModifiedFiles,
    reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    setToastMessage,
  })

  const shouldLoadGitHistory = !layout.inspectorCollapsed && !effectiveShowAIChat
  const gitHistory = useGitHistory(documentActions.activeTabPath, loadGitHistoryForPath, shouldLoadGitHistory, gitHistoryRefreshKey)


  return { activeDeletedFile, handleDiscardFile, hasGitRepository, gitModifiedCount, activeDocumentModified, deleteActions, handleCommitPush, commitFlow, handlePullSelectedRepository, handlePullRepository, selectedChangesModifiedFiles, handlePulseOpenDocument, handleReplaceActiveTabWithQueuedDiff, handleOpenDeletedDocument, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled, gitHistory, handleTrackedContentChange, handleTrackedSave, handlePullAndPushSelectedRepository, commitModifiedFiles, suggestedCommitMessage }
}

function useDocumentGitFiles(options: Pick<Options, 'gitSurfaces' | 'fileIndex' | 'resolvedPath' | 'gitFeaturesEnabled' | 'documentActions' | 'effectiveSelection' | 'entriesByPath' | 'loadModifiedFilesForRepository' | 'setToastMessage' | 'visibleEntries'>) {
  const { gitSurfaces, fileIndex, resolvedPath, gitFeaturesEnabled, documentActions, effectiveSelection, entriesByPath, loadModifiedFilesForRepository, setToastMessage, visibleEntries } = options
  const allGitModifiedFiles = useMemo(
    () => mergeModifiedFiles(
      gitSurfaces.allModifiedFiles,
      activeDocumentRootModifiedFiles(fileIndex.modifiedFiles, resolvedPath),
    ),
    [gitSurfaces.allModifiedFiles, resolvedPath, fileIndex.modifiedFiles],
  )
  const selectedChangesModifiedFiles = gitSurfaces.changesModifiedFiles
  const commitModifiedFiles = gitSurfaces.commitModifiedFiles
  const changesRepositoryPath = gitSurfaces.changesRepositoryPath
  const gitModifiedCount = gitFeaturesEnabled ? allGitModifiedFiles.length : 0

  const {
    activeDeletedFile,
    activeDocumentModified,
    handleDiscardFile,
    handleOpenDeletedDocument,
    handlePendingDiffHandled,
    handlePulseOpenDocument,
    handleReplaceActiveTabWithQueuedDiff,
    loadDiffAtCommitForPath,
    loadDiffForPath,
    loadGitHistoryForPath,
    pendingDiffRequest,
  } = useGitFileWorkflows({
    activeTabPath: documentActions.activeTabPath,
    allGitModifiedFiles,
    changesRepositoryPath,
    effectiveSelection,
    entriesByPath,
    historyRepositoryPath: gitSurfaces.historyRepositoryPath,
    loadModifiedFilesForRepository,
    onCloseAllTabs: () => { if (documentActions.activeTabPath) documentActions.removeTab(documentActions.activeTabPath) },
    onOpenTabWithContent: documentActions.openTabWithContent,
    onReplaceActiveTab: documentActions.handleReplaceActiveTab,
    onSelectDocument: documentActions.handleSelectDocument,
    reloadDocumentRoot: fileIndex.reloadDocumentRoot,
    resolvedPath,
    selectedChangesModifiedFiles,
    setToastMessage,
    tabs: documentActions.tabs,
    documentEntries: fileIndex.entries,
    visibleEntries,
  })


  return { commitModifiedFiles, allGitModifiedFiles, changesRepositoryPath, loadGitHistoryForPath, activeDeletedFile, handleDiscardFile, gitModifiedCount, activeDocumentModified, selectedChangesModifiedFiles, handlePulseOpenDocument, handleReplaceActiveTabWithQueuedDiff, handleOpenDeletedDocument, loadDiffForPath, loadDiffAtCommitForPath, pendingDiffRequest, handlePendingDiffHandled }
}

function useDocumentCommitFlow(options: Pick<Options, 'aiFeaturesEnabled' | 'settings' | 'quickPromptTarget' | 'quickPromptTargetReady' | 'appSave' | 'refreshGitModifiedFiles' | 'loadModifiedFilesForRepository' | 'refreshRemoteStatusForRepository' | 'setToastMessage' | 'autoSync' | 'automaticGitEnabled' | 'activeGitRepositoryPaths' | 'appLocale' | 'gitSurfaces' | 'resolvedPath' | 'gitFeaturesEnabled' | 'gitRepoState'> & Pick<ReturnType<typeof useDocumentGitFiles>, 'commitModifiedFiles'>) {
  const { aiFeaturesEnabled, settings, quickPromptTarget, quickPromptTargetReady, appSave, refreshGitModifiedFiles, loadModifiedFilesForRepository, refreshRemoteStatusForRepository, setToastMessage, autoSync, automaticGitEnabled, activeGitRepositoryPaths, appLocale, gitSurfaces, resolvedPath, commitModifiedFiles, gitFeaturesEnabled, gitRepoState } = options
  const commitFlow = useCommitFlow({
    aiFeaturesEnabled,
    autoGitAiCommitMessagesEnabled: settings.autogit_use_ai_commit_messages === true,
    commitMessageTarget: quickPromptTarget,
    commitMessageTargetReady: quickPromptTargetReady,
    savePending: appSave.savePending,
    loadModifiedFiles: refreshGitModifiedFiles,
    loadModifiedFilesForDocumentRootPath: loadModifiedFilesForRepository,
    resolveRemoteStatusForDocumentRootPath: refreshRemoteStatusForRepository,
    setToastMessage,
    onPushRejected: autoSync.handlePushRejected,
    automaticDocumentRootPaths: automaticGitEnabled ? activeGitRepositoryPaths : [],
    locale: appLocale,
    manualDocumentRootPath: gitSurfaces.commitRepositoryPath,
    documentRootPath: resolvedPath,
  })
  const suggestedCommitMessage = useMemo(() => generateCommitMessage(commitModifiedFiles), [commitModifiedFiles])
  const hasGitRepository = gitFeaturesEnabled && gitRepoState !== 'missing'

  return { hasGitRepository, commitFlow, suggestedCommitMessage }
}
