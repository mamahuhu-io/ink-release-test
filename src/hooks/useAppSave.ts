import type { PendingContent } from './editorSaveTypes'
import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useEditorSaveWithLinks } from './useEditorSaveWithLinks'
import { flushEditorContent } from '../utils/autoSave'
import type { FileEntry } from '../types'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { canWriteDocumentPath, type PersistenceScope } from '../utils/documentPathScope'
import type { AppSaveDeps, TabState } from './appSaveTypes'
import { findUnsavedFallback, useCurrentValueRef, useDocumentPathRegistry, documentRootPathForTabPath } from './useDocumentRenameCoordinator'

    interface EditorPersistenceOptions {
      updateEntry: AppSaveDeps['updateEntry']
      setTabs: AppSaveDeps['setTabs']
      setToastMessage: AppSaveDeps['setToastMessage']
      loadModifiedFiles: AppSaveDeps['loadModifiedFiles']
      trackUnsaved?: AppSaveDeps['trackUnsaved']
      clearUnsaved: AppSaveDeps['clearUnsaved']
      onInternalDocumentWrite?: AppSaveDeps['onInternalDocumentWrite']
      reloadViews?: AppSaveDeps['reloadViews']
      resolveCurrentPath: (path: string) => string
      resolvePathBeforeSave: (path: string) => Promise<string>
      canPersist: boolean
      persistenceScope: PersistenceScope
      locale: AppLocale
    }

    function useAppSaveStateRefs({
      tabs,
      activeTabPath,
      unsavedPaths,
    }: Pick<AppSaveDeps, 'tabs' | 'activeTabPath' | 'unsavedPaths'>) {
      return {
        tabsRef: useCurrentValueRef(tabs),
        activeTabPathRef: useCurrentValueRef(activeTabPath),
        unsavedPathsRef: useCurrentValueRef(unsavedPaths),
      }
    }

    function useFlushBeforeAction(options: {
      canPersist: boolean
      resolveCurrentPath: (path: string) => string
      savePendingForPath: (path: string) => Promise<boolean>
      tabsRef: MutableRefObject<TabState[]>
      unsavedPathsRef: MutableRefObject<Set<string>>
      clearUnsaved: AppSaveDeps['clearUnsaved']
      setToastMessage: AppSaveDeps['setToastMessage']
      locale: AppLocale
    }) {
      const { canPersist, resolveCurrentPath, savePendingForPath, tabsRef, unsavedPathsRef, clearUnsaved, setToastMessage, locale } = options
  const t = useMemo(() => createTranslator(locale), [locale])

  return useCallback(
    async (path: string) => {
    const currentPath = resolveCurrentPath(path)
    if (!canPersist) {
      if (unsavedPathsRef.current.has(currentPath)) setToastMessage(t('save.toast.missingSaveTarget'))
      return
    }
    try {
      await flushEditorContent(currentPath, {
        savePendingForPath,
          getTabContent: (p) => tabsRef.current.find((t) => t.entry.path === p)?.content,
        isUnsaved: (p) => unsavedPathsRef.current.has(p),
          onSaved: (p) => {
            clearUnsaved(p)
          },
      })
    } catch (err) {
      setToastMessage(t('save.error.autoFailed', { error: String(err) }))
      throw err
    }
    },
    [
      canPersist,
      resolveCurrentPath,
      savePendingForPath,
      tabsRef,
      unsavedPathsRef,
      clearUnsaved,
      setToastMessage,
      t,
    ],
  )
}

async function preparePathForManualRename({
  path,
  resolveCurrentPath,
  resolvePathBeforeSave,
  savePendingForPath,
}: {
  path: string
  resolveCurrentPath: (path: string) => string
  resolvePathBeforeSave: (path: string) => Promise<string>
  savePendingForPath: (path: string) => Promise<boolean>
}): Promise<string> {
  const currentPath = resolveCurrentPath(path)
  await savePendingForPath(currentPath)
  const settledPath = await resolvePathBeforeSave(currentPath)
  return settledPath
}

function useRenameHandlers(options: {
  resolveCurrentPath: (path: string) => string
  resolvePathBeforeSave: (path: string) => Promise<string>
  savePendingForPath: (path: string) => Promise<boolean>
  handleRenameDocument: AppSaveDeps['handleRenameDocument']
  handleRenameFilename: AppSaveDeps['handleRenameFilename']
  resolvedPath: string
  tabsRef: MutableRefObject<TabState[]>
  replaceRenamedEntry: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void
  loadModifiedFiles: AppSaveDeps['loadModifiedFiles']
}) {
  const { resolveCurrentPath, resolvePathBeforeSave, savePendingForPath, handleRenameDocument, handleRenameFilename, resolvedPath, tabsRef, replaceRenamedEntry, loadModifiedFiles } = options
  const handleFilenameRename = useCallback(
    async (path: string, newFilenameStem: string) => {
    const currentPath = await preparePathForManualRename({
      path,
      resolveCurrentPath,
      resolvePathBeforeSave,
      savePendingForPath,
    })
    const renameDocumentRootPath = documentRootPathForTabPath(tabsRef.current, currentPath, resolvedPath)
      const renamed = await handleRenameFilename(currentPath, newFilenameStem, renameDocumentRootPath, replaceRenamedEntry)
      if (renamed === null || renamed === false) return false
      loadModifiedFiles()
      return true
    },
    [
      resolveCurrentPath,
      resolvePathBeforeSave,
      savePendingForPath,
      tabsRef,
      resolvedPath,
      handleRenameFilename,
      replaceRenamedEntry,
      loadModifiedFiles,
    ],
  )

  const handleTitleSync = useCallback(
    (path: string, newTitle: string) => {
    void preparePathForManualRename({
      path,
      resolveCurrentPath,
      resolvePathBeforeSave,
      savePendingForPath,
    })
      .then((currentPath) => {
        const renameDocumentRootPath = documentRootPathForTabPath(tabsRef.current, currentPath, resolvedPath)
        return handleRenameDocument(currentPath, newTitle, renameDocumentRootPath, replaceRenamedEntry)
      })
      .then(loadModifiedFiles)
      .catch((err) => console.error('Title rename failed:', err))
    },
    [
      resolveCurrentPath,
      resolvePathBeforeSave,
      savePendingForPath,
      tabsRef,
      resolvedPath,
      handleRenameDocument,
      replaceRenamedEntry,
      loadModifiedFiles,
    ],
  )

  return { handleFilenameRename, handleTitleSync }
}

function useHandleSaveAction({
  handleSaveRaw,
  tabs,
  activeTabPath,
  unsavedPaths,
  resolveCurrentPath,
}: {
  handleSaveRaw: (unsavedFallback?: { path: string; content: string }) => Promise<boolean>
  tabs: TabState[]
  activeTabPath: string | null
  unsavedPaths: Set<string>
  resolveCurrentPath: (path: string) => string
}) {
  return useCallback(async () => {
    const resolvedActiveTabPath = activeTabPath ? resolveCurrentPath(activeTabPath) : null
    const saveCompleted = await handleSaveRaw(
      findUnsavedFallback({
      tabs,
      activeTabPath: resolvedActiveTabPath,
      unsavedPaths,
      }),
    )
    if (!saveCompleted) return false
    return true
  }, [handleSaveRaw, tabs, activeTabPath, unsavedPaths, resolveCurrentPath])
}

function useEditorPersistence(options: EditorPersistenceOptions) {
  const { updateEntry, setTabs, setToastMessage, loadModifiedFiles, trackUnsaved, clearUnsaved, onInternalDocumentWrite, reloadViews, resolveCurrentPath, resolvePathBeforeSave, canPersist, persistenceScope, locale } = options
  const onAfterSave = useCallback(() => {
    loadModifiedFiles()
  }, [loadModifiedFiles])

  const onDocumentPersisted = useCallback(
    (path: string) => {
    onInternalDocumentWrite?.(path)
    clearUnsaved(path)
    if (path.endsWith('.yml')) reloadViews?.()
    },
    [clearUnsaved, onInternalDocumentWrite, reloadViews],
  )

  const {
        handleSave: handleSaveRaw,
        handleContentChange: handleContentChangeRaw,
        savePendingForPath: savePendingForPathRaw,
        savePending,
        completeRecoveredContent,
      } = useEditorSaveWithLinks({
        updateEntry,
        setTabs,
        setToastMessage,
        onAfterSave,
        onBeforePersist: onInternalDocumentWrite,
        onDocumentPersisted,
        resolvePath: resolveCurrentPath,
        resolvePathBeforeSave,
        canPersist,
        persistenceScope,
        locale,
      })

      const handleContentChange = useCallback(
        (path: string, content: string) => {
        const currentPath = resolveCurrentPath(path)
        if (!canWriteDocumentPath(currentPath, persistenceScope)) return
        trackUnsaved?.(currentPath)
        handleContentChangeRaw(currentPath, content)
        },
        [handleContentChangeRaw, persistenceScope, resolveCurrentPath, trackUnsaved],
      )

      const savePendingForPath = useCallback(
        (path: string) => {
        const currentPath = resolveCurrentPath(path)
        return canWriteDocumentPath(currentPath, persistenceScope)
          ? savePendingForPathRaw(currentPath)
          : Promise.resolve(false)
        },
        [savePendingForPathRaw, persistenceScope, resolveCurrentPath],
      )

      return {
        handleSaveRaw,
        handleContentChange,
        savePendingForPath,
        savePending,
        completeRecoveredContent,
      }
    }

    function useReplaceRenamedEntry({
      registerRenamedPath,
      replaceEntry,
    }: {
      registerRenamedPath: (oldPath: string, newPath: string) => void
      replaceEntry: AppSaveDeps['replaceEntry']
    }) {
      return useCallback(
        (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => {
        registerRenamedPath(oldPath, newEntry.path)
        replaceEntry(oldPath, newEntry, newContent)
        },
        [registerRenamedPath, replaceEntry],
      )
    }

    function useAppSaveHandlers(options: {
      contentChangeRef: MutableRefObject<(path: string, content: string) => void>
      handleContentChange: (path: string, content: string) => void
      canPersist: boolean
      activeTabPath: string | null
      resolveCurrentPath: (path: string) => string
      resolvePathBeforeSave: (path: string) => Promise<string>
      savePendingForPath: (path: string) => Promise<boolean>
      tabsRef: MutableRefObject<TabState[]>
      unsavedPathsRef: MutableRefObject<Set<string>>
      clearUnsaved: AppSaveDeps['clearUnsaved']
      setToastMessage: AppSaveDeps['setToastMessage']
      locale: AppLocale
      handleRenameDocument: AppSaveDeps['handleRenameDocument']
      handleRenameFilename: AppSaveDeps['handleRenameFilename']
      resolvedPath: string
      replaceRenamedEntry: (oldPath: string, newEntry: Partial<FileEntry> & { path: string }, newContent: string) => void
      loadModifiedFiles: AppSaveDeps['loadModifiedFiles']
      handleSaveRaw: (unsavedFallback?: { path: string; content: string }) => Promise<boolean>
      tabs: TabState[]
      unsavedPaths: Set<string>
    }) {
      const { contentChangeRef, handleContentChange, canPersist, activeTabPath, resolveCurrentPath, resolvePathBeforeSave, savePendingForPath, tabsRef, unsavedPathsRef, clearUnsaved, setToastMessage, locale, handleRenameDocument, handleRenameFilename, resolvedPath, replaceRenamedEntry, loadModifiedFiles, handleSaveRaw, tabs, unsavedPaths } = options
  useEffect(() => { contentChangeRef.current = handleContentChange }, [contentChangeRef, handleContentChange])

  const flushBeforeAction = useFlushBeforeAction({
    canPersist,
    resolveCurrentPath,
    savePendingForPath,
    tabsRef,
    unsavedPathsRef,
    clearUnsaved,
    setToastMessage,
    locale,
  })
  const { handleFilenameRename, handleTitleSync } = useRenameHandlers({
    resolveCurrentPath,
    resolvePathBeforeSave,
    savePendingForPath,
    handleRenameDocument,
    handleRenameFilename,
    resolvedPath,
    tabsRef,
    replaceRenamedEntry,
    loadModifiedFiles,
  })
  const handleSave = useHandleSaveAction({
    handleSaveRaw,
    tabs,
    activeTabPath,
    unsavedPaths,
    resolveCurrentPath,
  })

  return {
    handleFilenameRename,
    handleSave,
    handleTitleSync,
    flushBeforeAction,
  }
}

function useDocumentPersistenceScope(resolvedPath: string, writableDocumentRootPaths?: readonly string[], writableDocumentFiles?: readonly string[]) {
  const persistenceScope = useMemo(() => ({
    directories: writableDocumentRootPaths ?? (resolvedPath ? [resolvedPath] : []),
    files: writableDocumentFiles ?? [],
  }), [resolvedPath, writableDocumentFiles, writableDocumentRootPaths])
  return persistenceScope
}

function useAppSaveServices(
  options: AppSaveDeps,
  canPersist: boolean,
) {
  const { replaceEntry, resolvedPath, writableDocumentRootPaths, writableDocumentFiles, locale = 'en' } = options
  const persistenceScope = useDocumentPersistenceScope(resolvedPath, writableDocumentRootPaths, writableDocumentFiles)
  const {
    registerRenamedPath,
    resolveCurrentPath,
    resolvePathBeforeSave,
  } = useDocumentPathRegistry()
  const { handleSaveRaw, handleContentChange, savePendingForPath, savePending, completeRecoveredContent } = useEditorPersistence({
    ...options,
    resolveCurrentPath,
    resolvePathBeforeSave,
    canPersist,
    persistenceScope,
    locale,
  })
  const replaceRenamedEntry = useReplaceRenamedEntry({
    registerRenamedPath,
    replaceEntry,
  })
  return { registerRenamedPath, resolveCurrentPath, resolvePathBeforeSave, handleSaveRaw, handleContentChange, savePendingForPath, savePending, completeRecoveredContent, replaceRenamedEntry }
}

export function useAppSave(options: AppSaveDeps) {
  const { setToastMessage, loadModifiedFiles, clearUnsaved, unsavedPaths, tabs, activeTabPath, handleRenameDocument, handleRenameFilename: handleRenameFilenameRaw, resolvedPath, locale = 'en' } = options
  const contentChangeRef = useRef<(path: string, content: string) => void>(() => {})
  const canPersist = resolvedPath.trim().length > 0 || Boolean(options.writableDocumentFiles?.length)
  const refs = useAppSaveStateRefs({ tabs, activeTabPath, unsavedPaths })
  const { tabsRef, unsavedPathsRef } = refs
  const { registerRenamedPath, resolveCurrentPath, resolvePathBeforeSave, handleSaveRaw, handleContentChange, savePendingForPath, savePending, completeRecoveredContent, replaceRenamedEntry } = useAppSaveServices(options, canPersist)
  const { handleFilenameRename, handleSave, handleTitleSync, flushBeforeAction } = useAppSaveHandlers({
    contentChangeRef,
    handleContentChange,
    canPersist,
    activeTabPath,
    resolveCurrentPath,
    savePendingForPath,
    tabsRef,
    unsavedPathsRef,
    clearUnsaved,
    setToastMessage,
    locale,
    handleRenameDocument,
    handleRenameFilename: handleRenameFilenameRaw,
    resolvedPath,
    resolvePathBeforeSave,
    replaceRenamedEntry,
    loadModifiedFiles,
    handleSaveRaw,
    tabs,
    unsavedPaths,
  })

  const completeDraftRecovery = useCallback((snapshot: PendingContent): boolean => {
    if (resolveCurrentPath(snapshot.path) !== snapshot.path) return false
    const tab = tabsRef.current.find(item => item.entry.path === snapshot.path)
    if (tab && tab.content !== snapshot.content) return false
    if (!completeRecoveredContent(snapshot)) return false
    clearUnsaved(snapshot.path)
    return true
  }, [clearUnsaved, completeRecoveredContent, resolveCurrentPath, tabsRef])

  return {
    contentChangeRef,
    completeDraftRecovery,
    handleContentChange,
    handleFilenameRename,
    handleSave,
    handleTitleSync,
    savePending,
    savePendingForPath,
    trackRenamedPath: registerRenamedPath,
    flushBeforeAction,
  }
}
