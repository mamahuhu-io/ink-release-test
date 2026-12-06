import { useCallback, type MutableRefObject } from 'react'
import type { FileEntry, FrontmatterValue } from '../types'
import { cacheDocumentContent } from './useTabManagement'




import { runFrontmatterAndApply, type FrontmatterOpOptions } from './frontmatterOps'
import { findByFilePath, filePathFilename, filePathsMatch } from '../utils/filePathIdentity'


import type { ActionHistoryController } from './useActionHistory'
import type { DocumentActionsConfig } from './useDocumentActions'
import { entryDisplayLabel } from './documentFrontmatterOperations'
import type { TitleRenameDeps } from './documentFrontmatterOperations'
import type { RunFrontmatterOp } from './documentFrontmatterOperations'
import type { FrontmatterSnapshot } from './documentFrontmatterSnapshots'
import { updateFrontmatterAndMaybeRename } from './documentFrontmatterOperations'
import { applyFrontmatterCallbacks } from './documentFrontmatterOperations'
import { notifyFrontmatterPersisted } from './documentFrontmatterOperations'
import { shouldRecordFrontmatterHistory } from './documentFrontmatterSnapshots'
import { frontmatterSnapshotForMutation } from './documentFrontmatterSnapshots'
import { ABSENT_FRONTMATTER } from './documentFrontmatterSnapshots'
import { activePathGuardAllowsMutation } from './documentFrontmatterOperations'
import { flushBeforeDocumentMutation } from './documentFrontmatterOperations'


function handleMissingFrontmatterTarget({
  activeTabPathRef,
  closeAllTabs,
  entries,
  path,
  reloadDocumentRoot,
  setToastMessage,
}: {
  activeTabPathRef: MutableRefObject<string | null>
  closeAllTabs: () => void
  entries: FileEntry[]
  path: string
  reloadDocumentRoot?: () => Promise<unknown>
  setToastMessage: DocumentActionsConfig['setToastMessage']
}) {
  const entry = findByFilePath(entries, path)
  const label = entry ? entryDisplayLabel(entry) : filePathFilename(path) || 'Note'
  if (filePathsMatch(activeTabPathRef.current, path)) closeAllTabs()
  setToastMessage(`"${label}" could not be opened because its file is missing or moved.`)
  void reloadDocumentRoot?.()
}


export function useFrontmatterActionHandlers(functionOptions: {
  config: DocumentActionsConfig
  onPathRenamed?: (oldPath: string, newPath: string) => void
  resolvePath: (path: string) => string
  renameTabsRef: TitleRenameDeps['tabsRef']
  setTabs: React.Dispatch<React.SetStateAction<{ entry: FileEntry; content: string }[]>>
  activeTabPathRef: React.MutableRefObject<string | null>
  handleSwitchTab: (path: string) => void
  setToastMessage: (msg: string | null) => void
  updateTabContent: (path: string, newContent: string) => void
  runFrontmatterOp: RunFrontmatterOp
  actionHistory: ActionHistoryController
}) {
  const {
    config,
    onPathRenamed,
    resolvePath,
    renameTabsRef,
    setTabs,
    activeTabPathRef,
    handleSwitchTab,
    setToastMessage,
    updateTabContent,
    runFrontmatterOp,
    actionHistory,
  } = functionOptions
  const applySnapshot = useCallback(
    async (path: string, key: string, snapshot: FrontmatterSnapshot, options?: FrontmatterOpOptions) => {
    const currentPath = resolvePath(path)
    if (snapshot.exists) {
      await updateFrontmatterAndMaybeRename({
        config,
        deps: {
          documentRootPath: config.documentRootPath,
          tabsRef: renameTabsRef,
          reloadDocumentRoot: config.reloadDocumentRoot,
          replaceEntry: config.replaceEntry,
          onPathRenamed,
          setTabs,
          activeTabPathRef,
          handleSwitchTab,
          setToastMessage,
          updateTabContent,
          onInternalDocumentWrite: config.onInternalDocumentWrite,
        },
        path: currentPath,
        key,
        value: snapshot.value ?? null,
        options: { ...options, silent: true },
        runFrontmatterOp,
      })
      return
    }

    config.onInternalDocumentWrite?.(currentPath)
    const newContent = await runFrontmatterOp('delete', currentPath, key, undefined, { ...options, silent: true })
    if (!applyFrontmatterCallbacks({ config, path: currentPath, newContent })) return
    await notifyFrontmatterPersisted(config, key)
    },
    [
    activeTabPathRef,
    config,
    handleSwitchTab,
    onPathRenamed,
    renameTabsRef,
    resolvePath,
    runFrontmatterOp,
    setTabs,
    setToastMessage,
    updateTabContent,
    ],
  )

  const recordFrontmatterHistory = useCallback(
    (
    path: string,
    key: string,
    before: FrontmatterSnapshot,
    after: FrontmatterSnapshot,
    label: string,
    options?: FrontmatterOpOptions,
  ) => {
    actionHistory.record({
      label,
      path,
      undo: () => applySnapshot(path, key, before, options),
      redo: () => applySnapshot(path, key, after, options),
    })
    },
    [actionHistory, applySnapshot],
  )

  const handleUpdateFrontmatter = useCallback(
    async (path: string, key: string, value: FrontmatterValue, options?: FrontmatterOpOptions) => {
    const currentPath = resolvePath(path)
    const shouldRecordHistory = shouldRecordFrontmatterHistory(actionHistory, options)
    const before = shouldRecordHistory
        ? frontmatterSnapshotForMutation({
            entries: config.entries,
            path: currentPath,
            key,
          })
      : ABSENT_FRONTMATTER
    const updated = await updateFrontmatterAndMaybeRename({
      config,
      deps: {
        documentRootPath: config.documentRootPath,
        tabsRef: renameTabsRef,
        reloadDocumentRoot: config.reloadDocumentRoot,
        replaceEntry: config.replaceEntry,
        onPathRenamed,
        setTabs,
        activeTabPathRef,
        handleSwitchTab,
        setToastMessage,
        updateTabContent,
        onInternalDocumentWrite: config.onInternalDocumentWrite,
      },
      path: currentPath,
      key,
      value,
      options,
      runFrontmatterOp,
    })
    if (updated && shouldRecordHistory) {
      recordFrontmatterHistory(currentPath, key, before, { exists: true, value }, `Update ${key}`, options)
    }
    },
    [
      actionHistory,
      activeTabPathRef,
      config,
      handleSwitchTab,
      onPathRenamed,
      recordFrontmatterHistory,
      renameTabsRef,
      resolvePath,
      runFrontmatterOp,
      setTabs,
      setToastMessage,
      updateTabContent,
    ],
  )

  const handleDeleteProperty = useCallback(
    async (path: string, key: string, options?: FrontmatterOpOptions) => {
    const currentPath = resolvePath(path)
    const shouldRecordHistory = shouldRecordFrontmatterHistory(actionHistory, options)
    const before = shouldRecordHistory
        ? frontmatterSnapshotForMutation({
            entries: config.entries,
            path: currentPath,
            key,
          })
      : ABSENT_FRONTMATTER
    if (!activePathGuardAllowsMutation(currentPath, activeTabPathRef, options)) return
    const canFlush = await flushBeforeDocumentMutation(currentPath, config.flushBeforeDocumentMutation)
    if (!canFlush) return
    if (!activePathGuardAllowsMutation(currentPath, activeTabPathRef, options)) return

    config.onInternalDocumentWrite?.(currentPath)
    const newContent = await runFrontmatterOp('delete', currentPath, key, undefined, options)
    if (!applyFrontmatterCallbacks({ config, path: currentPath, newContent })) return
    await notifyFrontmatterPersisted(config, key)
    if (shouldRecordHistory) {
      recordFrontmatterHistory(currentPath, key, before, ABSENT_FRONTMATTER, `Delete ${key}`, options)
    }
    },
    [actionHistory, activeTabPathRef, config, recordFrontmatterHistory, resolvePath, runFrontmatterOp],
  )

  const handleAddProperty = useCallback(
    async (path: string, key: string, value: FrontmatterValue, options?: FrontmatterOpOptions) => {
    const currentPath = resolvePath(path)
    const shouldRecordHistory = shouldRecordFrontmatterHistory(actionHistory, options)
    const before = shouldRecordHistory
        ? frontmatterSnapshotForMutation({
            entries: config.entries,
            path: currentPath,
            key,
          })
      : ABSENT_FRONTMATTER
    if (!activePathGuardAllowsMutation(currentPath, activeTabPathRef, options)) return
    const canFlush = await flushBeforeDocumentMutation(currentPath, config.flushBeforeDocumentMutation)
    if (!canFlush) return
    if (!activePathGuardAllowsMutation(currentPath, activeTabPathRef, options)) return

    config.onInternalDocumentWrite?.(currentPath)
    const newContent = await runFrontmatterOp('update', currentPath, key, value, options)
    if (!applyFrontmatterCallbacks({ config, path: currentPath, newContent })) return
    await notifyFrontmatterPersisted(config, key)
    if (shouldRecordHistory) {
      recordFrontmatterHistory(currentPath, key, before, { exists: true, value }, `Update ${key}`, options)
    }
    },
    [actionHistory, activeTabPathRef, config, recordFrontmatterHistory, resolvePath, runFrontmatterOp],
  )

  return {
    handleUpdateFrontmatter,
    handleDeleteProperty,
    handleAddProperty,
  }
}


export function useFrontmatterRunner({
  activeTabPathRef,
  closeAllTabs,
  entries,
  reloadDocumentRoot,
  setToastMessage,
  updateEntry,
  updateTabContent,
}: {
  activeTabPathRef: MutableRefObject<string | null>
  closeAllTabs: () => void
  entries: FileEntry[]
  reloadDocumentRoot?: () => Promise<unknown>
  setToastMessage: DocumentActionsConfig['setToastMessage']
  updateEntry: DocumentActionsConfig['updateEntry']
  updateTabContent: (path: string, newContent: string) => void
}): RunFrontmatterOp {
  return useCallback(
    (op, path, key, value, options) =>
      runFrontmatterAndApply({
      op,
      path,
      key,
      value,
      callbacks: {
        cacheContent: cacheDocumentContent,
        updateTab: updateTabContent,
        updateEntry,
        toast: setToastMessage,
        getEntry: (p) => findByFilePath(entries, p),
          onMissingDocumentPath: (p) =>
            handleMissingFrontmatterTarget({
          activeTabPathRef,
          closeAllTabs,
          entries,
          path: p,
          reloadDocumentRoot,
          setToastMessage,
        }),
        shouldApply: (p) => activePathGuardAllowsMutation(p, activeTabPathRef, options),
      },
      options,
    }),
    [activeTabPathRef, closeAllTabs, entries, reloadDocumentRoot, setToastMessage, updateEntry, updateTabContent],
  )
}
