import { useCallback, useMemo, useRef, useState } from 'react'
import type { DocumentListMultiSelectionCommands } from '../components/document-list/multiSelectionCommands'
import { INK_DOCS_URL } from '../constants/feedback'
import { useAiAgentsOnboarding } from '../hooks/useAiAgentsOnboarding'
import { useAiAgentsStatus } from '../hooks/useAiAgentsStatus'
import { useAppAiWorkspaceBridge } from '../hooks/useAppAiWorkspaceBridge'
import { useAppPreferences } from '../hooks/useAppPreferences'
import { useDialogs } from '../hooks/useDialogs'
import { useDocumentFolderBoundary } from '../hooks/useDocumentFolderBoundary'
import { useDocumentRoots } from '../hooks/useDocumentRoots'
import { useFileActions } from '../hooks/useFileActions'
import { useGitRepositories } from '../hooks/useGitRepositories'
import { useGitSetupState } from '../hooks/useGitSetupState'
import { useLayoutPanels } from '../hooks/useLayoutPanels'
import { useNetworkStatus } from '../hooks/useNetworkStatus'
import { useOnboarding } from '../hooks/useOnboarding'
import { useSettings } from '../hooks/useSettings'
import { useAiGuidanceStatus } from '../hooks/useAiGuidanceStatus'
import { useDocumentRootPreferences } from '../hooks/useDocumentRootPreferences'
import { useFileIndex } from '../hooks/useFileIndex'
import { useFolderRegistry } from '../hooks/useFolderRegistry'
import { useRecentDocumentWrites } from '../hooks/useDirectoryWatcher'
import { useDocumentRootScope, useVisibleDocumentEntries } from '../hooks/useDocumentRootScope'
import { resolveEffectiveLocale, translate, type AppLocale } from '../lib/i18n'
import { isAiAgentInstalled } from '../lib/aiAgents'
import { areAiFeaturesEnabled } from '../lib/aiFeatures'
import type { AiTarget } from '../lib/aiTargets'
import { areGitFeaturesEnabled } from '../lib/gitSettings'
import { buildAiGuidanceRefreshKey } from '../lib/aiGuidance'
import type { GitSetupPreference, DocumentNavigationSelection, FileEntry } from '../types'
import { aiWorkspaceWindowContextForPath } from '../utils/appOrchestration'
import { activeGitRepositories } from '../utils/gitRepositories'
import { openExternalUrl } from '../utils/url'
import type { DocumentWindowParams } from '../utils/windowMode'

const DEFAULT_SELECTION: DocumentNavigationSelection = { kind: 'filter', filter: 'all' }

function useDocumentBootstrap(
  documentWindowParams: DocumentWindowParams | null,
  aiFeaturesEnabled: boolean,
  handleSetSelection: (selection: DocumentNavigationSelection) => void,
  setToastMessage: (message: string | null) => void,
  locale: AppLocale,
) {
  const documentBoundaryRef = useRef({
    save: async () => {},
    close: () => {},
    report: (error: unknown) => { console.warn(error) },
  })
  const folderRegistry = useFolderRegistry({
    locale,
    onSwitch: () => {
      if (documentWindowParams) return
      handleSetSelection(DEFAULT_SELECTION)
      documentBoundaryRef.current.close()
    },
    onToast: (msg) => setToastMessage(msg),
  })
  const folderNavigation = useDocumentFolderBoundary(folderRegistry,
    () => documentBoundaryRef.current.save(), (error, phase) => {
      if (phase === 'save') documentBoundaryRef.current.report(error)
      else setToastMessage(translate(locale, 'document.error.folderOperation', {
        error: error instanceof Error ? error.message : String(error),
      }))
    })
  const selectedDocumentRootPath = folderNavigation.selectedRoot
  const onboarding = useOnboarding((folderNavigation.selectedRoot ?? ''), {
    locale,
    registerFolder: folderNavigation.registerFolder,
  }, folderNavigation.loaded)
  const aiAgentsStatus = useAiAgentsStatus({
    enabled: aiFeaturesEnabled,
  })
  const aiAgentsOnboarding = useAiAgentsOnboarding(
    aiFeaturesEnabled && onboarding.state.status === 'ready' && !documentWindowParams,
  )

  const resolvedPath = documentWindowParams ? '' : folderNavigation.selectedRoot ?? ''
  return { documentBoundaryRef, folderRegistry, folderNavigation, selectedDocumentRootPath, onboarding, aiAgentsStatus, aiAgentsOnboarding, resolvedPath }
}

function useDocumentShell(documentWindowParams: DocumentWindowParams | null) {
  const [selection, setSelection] = useState<DocumentNavigationSelection>(DEFAULT_SELECTION)
  const [pendingDocumentListPdfExportPath, setPendingDocumentListPdfExportPath] = useState<string | null>(null)
  const handleSetSelection = useCallback((sel: DocumentNavigationSelection) => {
    setSelection(sel)
  }, [])
  const layout = useLayoutPanels(documentWindowParams ? { initialInspectorCollapsed: true } : undefined)
  const { setInspectorCollapsed } = layout
  const visibleDocumentsRef = useRef<FileEntry[]>([])
  const multiSelectionCommandRef = useRef<DocumentListMultiSelectionCommands | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [gitHistoryRefreshKey, setGitHistoryRefreshKey] = useState(0)
  const dialogs = useDialogs()
  const { closeAIChat, openAIChat, showAIChat } = dialogs
  const [showFeedback, setShowFeedback] = useState(false)
  const openFeedback = useCallback(() => setShowFeedback(true), [])
  const closeFeedback = useCallback(() => setShowFeedback(false), [])
  const openDocs = useCallback(() => {
    if (INK_DOCS_URL) void openExternalUrl(INK_DOCS_URL)
  }, [])
  const networkStatus = useNetworkStatus()
  const { settings, loaded: settingsLoaded, saveSettings } = useSettings()
  const aiFeaturesEnabled = areAiFeaturesEnabled(settings)

  return { selection, pendingDocumentListPdfExportPath, setPendingDocumentListPdfExportPath, handleSetSelection, layout, setInspectorCollapsed, visibleDocumentsRef, multiSelectionCommandRef, toastMessage, setToastMessage, gitHistoryRefreshKey, setGitHistoryRefreshKey, dialogs, closeAIChat, openAIChat, showAIChat, showFeedback, openFeedback, closeFeedback, openDocs, networkStatus, settings, settingsLoaded, saveSettings, aiFeaturesEnabled }
}

function useDocumentWorkspace(
  documentWindowParams: DocumentWindowParams | null,
  resolvedPath: string,
  settings: ReturnType<typeof useSettings>['settings'],
  folderNavigation: ReturnType<typeof useDocumentBootstrap>['folderNavigation'],
  setToastMessage: (message: string | null) => void,
) {
  const documentRoots = useDocumentRoots(resolvedPath, folderNavigation.recentFolders)
  const {
    folderRoots: folderDocumentRoots,
    selectedRootPath: scopedDocumentRootPath,
    indexedRoots: indexedDocumentRoots,
    inspectorRoots: inspectorDocumentRoots,
    visibleRootPaths: visibleDocumentRootPaths,
    writableRootPaths: writableDocumentRootPaths,
  } = useDocumentRootScope({
    roots: documentRoots.folders,
    documentRootPath: resolvedPath,
    loaded: folderNavigation.loaded,
    windowMode: Boolean(documentWindowParams),
  })
  const multipleDocumentRootsEnabled = true
  const documentRootOrder = useMemo(
    () => folderNavigation.recentFolders.map((folder) => folder.path),
    [folderNavigation.recentFolders],
  )
  const { config: documentRootPreferences, updateConfig } = useDocumentRootPreferences(resolvedPath)
  const gitFeaturesEnabled = areGitFeaturesEnabled(settings)
  const automaticGitEnabled = gitFeaturesEnabled && !documentWindowParams
  const handleGitSetupPreferenceChange = useCallback((preference: GitSetupPreference) => {
    updateConfig('git_setup_preference', preference)
  }, [updateConfig])
  const {
    dismissGitSetupDialog,
    gitRepoState,
    handleInitGitRepo,
    neverForDocumentRootGitSetupDialog,
    openGitSetupDialog,
    shouldShowGitSetupDialog,
  } = useGitSetupState({
    locale: resolveEffectiveLocale(settings.ui_language),
    gitSetupPreference: documentRootPreferences.git_setup_preference,
    onGitSetupPreferenceChange: handleGitSetupPreferenceChange,
    onToast: setToastMessage,
    resolvedPath,
    windowMode: Boolean(documentWindowParams),
  })

  const fileIndex = useFileIndex(
    folderNavigation.loaded ? resolvedPath : '',
    indexedDocumentRoots,
    folderDocumentRoots,
    { loadModifiedFiles: automaticGitEnabled },
  )
  return { documentRoots, indexedDocumentRoots, scopedDocumentRootPath, inspectorDocumentRoots, multipleDocumentRootsEnabled, visibleDocumentRootPaths, writableDocumentRootPaths, documentRootOrder, documentRootPreferences, updateConfig, gitFeaturesEnabled, automaticGitEnabled, dismissGitSetupDialog, gitRepoState, handleInitGitRepo, neverForDocumentRootGitSetupDialog, openGitSetupDialog, shouldShowGitSetupDialog, fileIndex }
}

function useDocumentNavigationBootstrap(documentWindowParams: DocumentWindowParams | null) {
  const aiWorkspaceWindow = false
  const { selection, pendingDocumentListPdfExportPath, setPendingDocumentListPdfExportPath, handleSetSelection, layout, setInspectorCollapsed, visibleDocumentsRef, multiSelectionCommandRef, toastMessage, setToastMessage, gitHistoryRefreshKey, setGitHistoryRefreshKey, dialogs, closeAIChat, openAIChat, showAIChat, showFeedback, openFeedback, closeFeedback, openDocs, networkStatus, settings, settingsLoaded, saveSettings, aiFeaturesEnabled } = useDocumentShell(documentWindowParams)
  const { documentBoundaryRef, folderRegistry, folderNavigation, selectedDocumentRootPath, onboarding, aiAgentsStatus, aiAgentsOnboarding, resolvedPath } = useDocumentBootstrap(documentWindowParams, aiFeaturesEnabled, handleSetSelection, setToastMessage, resolveEffectiveLocale(settings.ui_language))
  const aiWorkspaceWindowContext = useMemo(() => aiWorkspaceWindowContextForPath(resolvedPath), [resolvedPath])
  const [settingsInitialSectionId, setSettingsInitialSectionId] = useState<string | null>(null)
  const {
    effectiveShowAIChat,
    handleOpenAiSettings,
    handleOpenDockedAiWorkspace,
  } = useAppAiWorkspaceBridge({
    aiFeaturesEnabled,
    aiWorkspaceWindow,
    closeAIChat,
    modelSelectorAvailable: isAiAgentInstalled(aiAgentsStatus, 'claude_code')
      || isAiAgentInstalled(aiAgentsStatus, 'codex'),
    openAIChat,
    openSettings: dialogs.openSettings,
    setSettingsInitialSectionId,
    showAIChat,
  })
  const handleToggleAiWorkspace = useCallback(() => {
    if (effectiveShowAIChat) {
      closeAIChat()
      return
    }
    handleOpenDockedAiWorkspace()
  }, [closeAIChat, effectiveShowAIChat, handleOpenDockedAiWorkspace])
  const [lastAiWorkspaceConversationId, setLastAiWorkspaceConversationId] = useState<string | null>(null)
  const handleActiveAiWorkspaceConversationChange = useCallback((id: string) => {
    setLastAiWorkspaceConversationId(id)
  }, [])
  const [lastAiWorkspaceTarget, setLastAiWorkspaceTarget] = useState<AiTarget | null>(null)
  const handleActiveAiWorkspaceTargetChange = useCallback((target: AiTarget) => {
    setLastAiWorkspaceTarget((current) => (current?.id === target.id ? current : target))
  }, [])
  const { documentRoots, indexedDocumentRoots, scopedDocumentRootPath, inspectorDocumentRoots, multipleDocumentRootsEnabled, visibleDocumentRootPaths, writableDocumentRootPaths, documentRootOrder, documentRootPreferences, updateConfig, gitFeaturesEnabled, automaticGitEnabled, dismissGitSetupDialog, gitRepoState, handleInitGitRepo, neverForDocumentRootGitSetupDialog, openGitSetupDialog, shouldShowGitSetupDialog, fileIndex } = useDocumentWorkspace(documentWindowParams, resolvedPath, settings, folderNavigation, setToastMessage)
  return { aiWorkspaceWindow, selection, pendingDocumentListPdfExportPath, setPendingDocumentListPdfExportPath, handleSetSelection, layout, setInspectorCollapsed, visibleDocumentsRef, multiSelectionCommandRef, toastMessage, setToastMessage, gitHistoryRefreshKey, setGitHistoryRefreshKey, dialogs, closeAIChat, openAIChat, showAIChat, showFeedback, openFeedback, closeFeedback, openDocs, networkStatus, settings, settingsLoaded, saveSettings, aiFeaturesEnabled, documentBoundaryRef, folderRegistry, folderNavigation, selectedDocumentRootPath, onboarding, aiAgentsStatus, aiAgentsOnboarding, resolvedPath, aiWorkspaceWindowContext, settingsInitialSectionId, setSettingsInitialSectionId, effectiveShowAIChat, handleOpenAiSettings, handleOpenDockedAiWorkspace, handleToggleAiWorkspace, lastAiWorkspaceConversationId, setLastAiWorkspaceConversationId, handleActiveAiWorkspaceConversationChange, lastAiWorkspaceTarget, setLastAiWorkspaceTarget, handleActiveAiWorkspaceTargetChange, documentRoots, indexedDocumentRoots, scopedDocumentRootPath, inspectorDocumentRoots, multipleDocumentRootsEnabled, visibleDocumentRootPaths, writableDocumentRootPaths, documentRootOrder, documentRootPreferences, updateConfig, gitFeaturesEnabled, automaticGitEnabled, dismissGitSetupDialog, gitRepoState, handleInitGitRepo, neverForDocumentRootGitSetupDialog, openGitSetupDialog, shouldShowGitSetupDialog, fileIndex }
}

function useDocumentNavigationCollections({ aiFeaturesEnabled, resolvedPath, documentRoots, scopedDocumentRootPath, visibleDocumentRootPaths, automaticGitEnabled, fileIndex }: ReturnType<typeof useDocumentNavigationBootstrap>) {
  const gitRepositories = useMemo(() => activeGitRepositories({
    documentRootPath: scopedDocumentRootPath,
    roots: documentRoots.folders,
  }), [documentRoots.folders, scopedDocumentRootPath])
  const activeGitRepositoryPaths = useMemo(
    () => gitRepositories.map((repository) => repository.path),
    [gitRepositories],
  )
  const gitSurfaces = useGitRepositories({
    defaultDocumentRootPath: scopedDocumentRootPath,
    enabled: automaticGitEnabled,
    repositories: gitRepositories,
  })
  const watchedDocumentRootPaths = useMemo(() => {
    if (visibleDocumentRootPaths && visibleDocumentRootPaths.length > 0) return visibleDocumentRootPaths
    return resolvedPath.trim() ? [resolvedPath] : []
  }, [resolvedPath, visibleDocumentRootPaths])
  const visibleEntries = useVisibleDocumentEntries(fileIndex.entries, visibleDocumentRootPaths)
  const runtimeMissingDocumentRootPath = fileIndex.unavailableDocumentRootPath
  const {
    markInternalWrite: markRecentDocumentWrite,
    filterExternalPaths: filterExternalDocumentPaths,
  } = useRecentDocumentWrites({
    documentRootPath: resolvedPath,
    documentRootPaths: watchedDocumentRootPaths,
  })
  const {
    status: aiGuidanceStatus,
    refresh: refreshAiGuidance,
  } = useAiGuidanceStatus(
    aiFeaturesEnabled ? resolvedPath : null,
    buildAiGuidanceRefreshKey(fileIndex.entries),
  )
  return { gitRepositories, activeGitRepositoryPaths, gitSurfaces, watchedDocumentRootPaths, visibleEntries, runtimeMissingDocumentRootPath, markRecentDocumentWrite, filterExternalDocumentPaths, aiGuidanceStatus, refreshAiGuidance }
}

function useDocumentNavigationPreferences(options: ReturnType<typeof useDocumentNavigationBootstrap> & ReturnType<typeof useDocumentNavigationCollections>) {
  const { selection, setToastMessage, settings, settingsLoaded, saveSettings, aiAgentsStatus, resolvedPath } = options
  const effectiveSelection = selection
  const isChangesSelection = effectiveSelection.kind === 'filter' && effectiveSelection.filter === 'changes'

  const {
    aiAgentPreferences,
    allDocumentsFileVisibility,
    appLocale,
    dateDisplayFormat,
    documentThemeMode,
    handleSetThemeMode,
    handleSetUiLanguage,
    handleToggleThemeMode,
    selectedUiLanguage,
    systemLocale,
  } = useAppPreferences({
    aiAgentsStatus,
    onToast: setToastMessage,
    saveSettings,
    settings,
    settingsLoaded,
  })
  const fileActions = useFileActions({
    locale: appLocale,
    selection: effectiveSelection,
    setToastMessage,
    documentRootPath: resolvedPath,
  })
  return { effectiveSelection, isChangesSelection, aiAgentPreferences, allDocumentsFileVisibility, appLocale, dateDisplayFormat, documentThemeMode, handleSetThemeMode, handleSetUiLanguage, handleToggleThemeMode, selectedUiLanguage, systemLocale, fileActions }
}

export function useDocumentNavigationContext(documentWindowParams: DocumentWindowParams | null) {
  const bootstrap = useDocumentNavigationBootstrap(documentWindowParams)
  const collections = useDocumentNavigationCollections(bootstrap)
  const preferences = useDocumentNavigationPreferences({ ...bootstrap, ...collections })
  return { ...bootstrap, ...collections, ...preferences }
}

