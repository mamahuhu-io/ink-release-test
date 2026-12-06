import { translate, type AppLocale } from '../lib/i18n'
import { useCallback, useEffect, useRef } from 'react'
import type { FileEntry } from '../types'

import { useTabManagement } from './useTabManagement'
import { renameDocumentSessionPaths } from './useDocumentSession'
import {
  GITIGNORED_VISIBILITY_APPLIED_EVENT,
  type GitignoredVisibilityAppliedEvent,
} from '../lib/gitignoredVisibilityEvents'
import { resolveEntry } from '../utils/wikilink'
import { useDocumentCreation } from './useDocumentCreation'
import { useDocumentRename } from './useDocumentRename'

import { filePathsMatch } from '../utils/filePathIdentity'
import type { DocumentRoot } from '../models/documentRoots'

import { useActionHistory, type ActionHistoryController, type ActionHistoryEntry } from './useActionHistory'

import { entryDisplayLabel } from './documentFrontmatterOperations'
import { useFrontmatterActionHandlers } from './useFrontmatterActions'
import { useFrontmatterRunner } from './useFrontmatterActions'


export interface DocumentActionsConfig {
  locale?: AppLocale
  retainOpenTabs?: boolean
  addEntry: (entry: FileEntry) => void
  removeEntry: (path: string) => void
  entries: FileEntry[]
  flushBeforeDocumentSwitch?: (path: string) => Promise<void>
  flushBeforeDocumentMutation?: (path: string) => Promise<void>
  reloadDocumentRoot?: () => Promise<unknown>
  setToastMessage: (msg: string | null) => void
  updateEntry: (path: string, patch: Partial<FileEntry>) => void
  documentRootPath: string
  preferredCreationRootPath?: string | null
  documentRoots?: readonly DocumentRoot[]
  addPendingSave?: (path: string) => void
  removePendingSave?: (path: string) => void
  trackUnsaved?: (path: string) => void
  clearUnsaved?: (path: string) => void
  unsavedPaths?: Set<string>
  markContentPending?: (path: string, content: string) => void
  onNewDocumentPersisted?: (path: string) => void
  replaceEntry?: (oldPath: string, patch: Partial<FileEntry> & { path: string }) => void
  onPathRenamed?: (oldPath: string, newPath: string) => void
  /** Called when document loading proves the active document root path is no longer usable. */
  onDocumentRootUnavailable?: (entry: FileEntry, error: unknown) => void | Promise<void>
  /** Called after frontmatter is written to disk — used for live-reloading theme CSS vars. */
  onFrontmatterContentChanged?: (path: string, content: string) => void
  /** Called after a frontmatter mutation is fully persisted, including follow-up renames. */
  onFrontmatterPersisted?: () => void | Promise<void>
  /** Called for document-action owned disk writes so file watchers can ignore app-originated changes. */
  onInternalDocumentWrite?: (path: string) => void
  /** Called after type files or type assignments change, so derived type surfaces can reload. */
  onTypeStateChanged?: () => void | Promise<void>
  /** Opens generated HTML in the system viewer without loading active content in Ink. */
  onOpenExternalFile?: (path: string) => void
}


type RenamedPathMap = Map<string, string>


interface RenamedPathLookup {
  renamedPaths: RenamedPathMap
  path: string
}


interface RenamedPathUpdate {
  renamedPaths: RenamedPathMap
  oldPath: string
  newPath: string
}


function resolveLatestDocumentPath({ renamedPaths, path }: RenamedPathLookup): string {
  let current = path
  const visited = new Set<string>()

  while (!visited.has(current)) {
    visited.add(current)
    const next = renamedPaths.get(current)
    if (!next || next === current) return current
    current = next
  }

  return current
}


function trackRenamedDocumentPath({ renamedPaths, oldPath, newPath }: RenamedPathUpdate): void {
  if (filePathsMatch(oldPath, newPath)) return
  const latestPath = resolveLatestDocumentPath({ renamedPaths, path: newPath })
  for (const [trackedOldPath, trackedNewPath] of renamedPaths) {
    if (trackedNewPath === oldPath) renamedPaths.set(trackedOldPath, latestPath)
  }
  renamedPaths.set(oldPath, latestPath)
}


interface NavigateWikilinkParams {
  createDocument: (target: string, sourceEntry?: FileEntry) => Promise<boolean>
  entries: FileEntry[]
  sourceEntry?: FileEntry
  target: string
  selectDocument: (entry: FileEntry) => Promise<void>
}


async function navigateWikilink({ createDocument, entries, sourceEntry, target, selectDocument }: NavigateWikilinkParams): Promise<void> {
  const found = resolveEntry(entries, target, sourceEntry)
  if (found) {
    await selectDocument(found)
    return
  }
  console.warn(`Navigation target not found: ${target}`)
  await createDocument(target, sourceEntry)
}


function buildTabManagementOptions(
  config: Pick<
    DocumentActionsConfig,
    'retainOpenTabs' | 'flushBeforeDocumentSwitch' | 'onDocumentRootUnavailable' | 'reloadDocumentRoot' | 'setToastMessage' | 'unsavedPaths' | 'locale'
  >,
) {
  const options: {
    retainOpenTabs: boolean
    beforeNavigate?: (fromPath: string, toPath: string) => Promise<void>
    hasUnsavedChanges: (path: string) => boolean
    onDocumentRootUnavailable: (entry: FileEntry, error: unknown) => void | Promise<void>
    onMissingDocumentPath: (entry: FileEntry) => void
    onUnreadableDocumentContent: (entry: FileEntry) => void
  } = {
    retainOpenTabs: config.retainOpenTabs ?? false,
    hasUnsavedChanges: (path) => config.unsavedPaths?.has(path) ?? false,
    onDocumentRootUnavailable: (entry, error) => {
      void config.onDocumentRootUnavailable?.(entry, error)
    },
    onMissingDocumentPath: (entry) => {
      const label = entryDisplayLabel(entry)
      config.setToastMessage(translate(config.locale ?? 'en', 'document.open.error.missing', { label }))
      void config.reloadDocumentRoot?.()
    },
    onUnreadableDocumentContent: (entry) => {
      const label = entryDisplayLabel(entry)
      config.setToastMessage(translate(config.locale ?? 'en', 'document.open.error.encoding', { label }))
    },
  }

  const flushBeforeDocumentSwitch = config.flushBeforeDocumentSwitch
  if (flushBeforeDocumentSwitch) {
    options.beforeNavigate = (fromPath: string) => flushBeforeDocumentSwitch(fromPath)
  }

  return options
}


function useGitignoredVisibilityTabCleanup({
  activeTabPathRef,
  closeAllTabs,
  setToastMessage,
  locale = 'en',
}: {
  activeTabPathRef: React.MutableRefObject<string | null>
  closeAllTabs: () => void
  setToastMessage: (msg: string | null) => void
  locale?: AppLocale
}) {
  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleVisibilityApplied = (event: Event) => {
      const { hide, visiblePaths } = (event as GitignoredVisibilityAppliedEvent).detail
      const activePath = activeTabPathRef.current
      if (!hide || !activePath || visiblePaths.some((path) => filePathsMatch(path, activePath))) return
      closeAllTabs()
      setToastMessage(translate(locale, 'document.gitignored.closed'))
    }

    window.addEventListener(GITIGNORED_VISIBILITY_APPLIED_EVENT, handleVisibilityApplied)
    return () => {
      window.removeEventListener(GITIGNORED_VISIBILITY_APPLIED_EVENT, handleVisibilityApplied)
    }
  }, [activeTabPathRef, closeAllTabs, locale, setToastMessage])
}


function useRenamedDocumentPathResolver(onPathRenamed?: (oldPath: string, newPath: string) => void) {
  const renamedPathsRef = useRef<RenamedPathMap>(new Map())
  const handlePathRenamed = useCallback(
    (oldPath: string, newPath: string) => {
      trackRenamedDocumentPath({
        renamedPaths: renamedPathsRef.current,
        oldPath,
        newPath,
      })
      renameDocumentSessionPaths(oldPath, newPath)
    onPathRenamed?.(oldPath, newPath)
    },
    [onPathRenamed],
  )
  const resolveActionPath = useCallback(
    (path: string) =>
      resolveLatestDocumentPath({
    renamedPaths: renamedPathsRef.current,
    path,
      }),
    [],
  )

  return { handlePathRenamed, resolveActionPath }
}


interface DocumentActionsResultParts {
  actionHistory: ActionHistoryController
  creation: ReturnType<typeof useDocumentCreation>
  frontmatterActions: ReturnType<typeof useFrontmatterActionHandlers>
  handleNavigateWikilink: (target: string, sourceEntry?: FileEntry | null) => Promise<void>
  handleSelectDocument: (entry: FileEntry) => Promise<void>
  rename: ReturnType<typeof useDocumentRename>
  tabMgmt: ReturnType<typeof useTabManagement>
}


function buildDocumentActionsResult({
  actionHistory,
  creation,
  frontmatterActions,
  handleNavigateWikilink,
  handleSelectDocument,
  rename,
  tabMgmt,
}: DocumentActionsResultParts) {
  return {
    ...tabMgmt,
    handleSelectDocument,
    handleNavigateWikilink,
    handleCreateDocument: creation.handleCreateDocument,
    handleCreateDocumentImmediate: creation.handleCreateDocumentImmediate,
    handleUpdateFrontmatter: frontmatterActions.handleUpdateFrontmatter,
    handleDeleteProperty: frontmatterActions.handleDeleteProperty,
    handleAddProperty: frontmatterActions.handleAddProperty,
    handleRenameDocument: rename.handleRenameDocument,
    handleRenameFilename: rename.handleRenameFilename,
    handleMoveDocumentToFolder: rename.handleMoveDocumentToFolder,
    handleMoveDocumentToRoot: rename.handleMoveDocumentToRoot,
    actionHistory,
    canUndo: actionHistory.canUndo,
    canRedo: actionHistory.canRedo,
    undoLabel: actionHistory.undoLabel,
    redoLabel: actionHistory.redoLabel,
    handleUndo: actionHistory.undo,
    handleRedo: actionHistory.redo,
  }
}


function useDocumentSelectionState(
  config: Pick<DocumentActionsConfig, 'entries' | 'setToastMessage' | 'locale'>,
  tabMgmt: ReturnType<typeof useTabManagement>,
) {
  const { entries, setToastMessage } = config
  const { activeTabPathRef, handleSelectDocument: selectDocument } = tabMgmt
  const handleSelectDocument = useCallback(
    async (entry: FileEntry) => selectDocument(entry),
    [selectDocument],
  )
  const revealActionHistoryTarget = useCallback(
    async (item: ActionHistoryEntry) => {
      const { path } = item
      if (!path || activeTabPathRef.current === path) return
      const entry = entries.find((candidate) => filePathsMatch(candidate.path, path))
      if (!entry) {
        setToastMessage(translate(config.locale ?? 'en', 'document.undo.error.missing'))
        throw new Error(`Action history target is unavailable: ${path}`)
      }
      await handleSelectDocument(entry)
    },
    [activeTabPathRef, config.locale, entries, handleSelectDocument, setToastMessage],
  )
  const actionHistory = useActionHistory({
    onRevealTarget: revealActionHistoryTarget,
    onToast: setToastMessage,
  })
  return { actionHistory, handleSelectDocument }
}


function useTabContentUpdater(setTabs: ReturnType<typeof useTabManagement>['setTabs']) {
  return useCallback((path: string, newContent: string) => {
    setTabs((previous) => {
      let changed = false
      const next = previous.map((tab) => {
        if (!filePathsMatch(tab.entry.path, path) || tab.content === newContent) return tab
        changed = true
        return { ...tab, content: newContent }
      })
      return changed ? next : previous
    })
  }, [setTabs])
}


function useConfiguredDocumentRename({
  config,
  handlePathRenamed,
  tabMgmt,
  updateTabContent,
}: {
  config: DocumentActionsConfig
  handlePathRenamed: (oldPath: string, newPath: string) => void
  tabMgmt: ReturnType<typeof useTabManagement>
  updateTabContent: (path: string, content: string) => void
}) {
  return useDocumentRename(
    {
      entries: config.entries,
      locale: config.locale,
      setToastMessage: config.setToastMessage,
      reloadDocumentRoot: config.reloadDocumentRoot,
      onPathRenamed: handlePathRenamed,
    },
    {
      tabs: tabMgmt.tabs,
      setTabs: tabMgmt.setTabs,
      activeTabPathRef: tabMgmt.activeTabPathRef,
      handleSwitchTab: tabMgmt.handleSwitchTab,
      updateTabContent,
    },
  )
}


function useWikilinkNavigation({
  creation,
  entries,
  handleSelectDocument,
  tabMgmt,
}: {
  creation: ReturnType<typeof useDocumentCreation>
  entries: FileEntry[]
  handleSelectDocument: (entry: FileEntry) => Promise<void>
  tabMgmt: ReturnType<typeof useTabManagement>
}) {
  return useCallback(
    (target: string, sourceEntry?: FileEntry | null) => navigateWikilink({
      createDocument: creation.handleCreateDocumentFromWikilink,
      entries,
      sourceEntry: sourceEntry === undefined
        ? tabMgmt.tabs.find((tab) => filePathsMatch(tab.entry.path, tabMgmt.activeTabPath))?.entry
        : sourceEntry ?? undefined,
      target,
      selectDocument: handleSelectDocument,
    }),
    [creation.handleCreateDocumentFromWikilink, entries, handleSelectDocument, tabMgmt.activeTabPath, tabMgmt.tabs],
  )
}


export function useDocumentActions(config: DocumentActionsConfig) {
  const { entries, setToastMessage, updateEntry } = config
  const { handlePathRenamed, resolveActionPath } = useRenamedDocumentPathResolver(config.onPathRenamed)
  const tabMgmt = useTabManagement(buildTabManagementOptions(config))
  const { actionHistory, handleSelectDocument } = useDocumentSelectionState(config, tabMgmt)
  useGitignoredVisibilityTabCleanup({
    locale: config.locale,
    activeTabPathRef: tabMgmt.activeTabPathRef,
    closeAllTabs: tabMgmt.closeAllTabs,
    setToastMessage,
  })
  const updateTabContent = useTabContentUpdater(tabMgmt.setTabs)
  const creation = useDocumentCreation(config, { openTabWithContent: tabMgmt.openTabWithContent })
  const rename = useConfiguredDocumentRename({ config, handlePathRenamed, tabMgmt, updateTabContent })
  const handleNavigateWikilink = useWikilinkNavigation({ creation, entries, handleSelectDocument, tabMgmt })
  const runFrontmatterOp = useFrontmatterRunner({
    activeTabPathRef: tabMgmt.activeTabPathRef,
    closeAllTabs: tabMgmt.closeAllTabs,
    entries,
    reloadDocumentRoot: config.reloadDocumentRoot,
    setToastMessage,
    updateEntry,
    updateTabContent,
  })
  const frontmatterActions = useFrontmatterActionHandlers({
    config,
    onPathRenamed: handlePathRenamed,
    resolvePath: resolveActionPath,
    renameTabsRef: rename.tabsRef,
    setTabs: tabMgmt.setTabs,
    activeTabPathRef: tabMgmt.activeTabPathRef,
    handleSwitchTab: tabMgmt.handleSwitchTab,
    setToastMessage,
    updateTabContent,
    runFrontmatterOp,
    actionHistory,
  })

  return buildDocumentActionsResult({
    actionHistory,
    creation,
    frontmatterActions,
    handleNavigateWikilink,
    handleSelectDocument,
    rename,
    tabMgmt,
  })
}
