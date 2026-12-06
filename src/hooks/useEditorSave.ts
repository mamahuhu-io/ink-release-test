import type { EditorSaveConfig, PendingContent, InFlightPendingSave, EditorSaveCommandsParams, Translator } from './editorSaveTypes'
import { formatSaveFailureMessage, resolveBufferedPath, matchesPendingPath, matchesPendingContent, reusableInFlightSave, persistResolvedContent, applyTabContent, persistPendingContent } from './editorSavePersistence'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react'
import { useSaveDocument } from './useSaveDocument'
import { createTranslator } from '../lib/i18n'
import { canWriteDocumentPath, type PersistenceScope } from '../utils/documentPathScope'

/**
 * Hook that manages editor content persistence with auto-save.
 * Content is auto-saved after a short idle window. Cmd+S flushes immediately.
 */
const noop = () => {}

export const AUTO_SAVE_DEBOUNCE_MS = 1_500
function useLatestValueRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  }, [value])
  return ref
}

function scheduleAutoSave({
  autoSaveTimerRef,
  flushPending,
  onAfterSaveRef,
  setToastMessage,
  t,
}: {
  autoSaveTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>
  flushPending: () => Promise<boolean>
  onAfterSaveRef: MutableRefObject<() => void>
  setToastMessage: EditorSaveConfig['setToastMessage']
  t: Translator
}): void {
  autoSaveTimerRef.current = setTimeout(async () => {
    autoSaveTimerRef.current = null
    try {
      const saved = await flushPending()
      if (saved) onAfterSaveRef.current()
    } catch (err) {
      console.error('Auto-save failed:', err)
      setToastMessage(formatSaveFailureMessage(err, t))
    }
  }, AUTO_SAVE_DEBOUNCE_MS)
}

function useOnAfterSaveRef(onAfterSave: () => void) {
  const onAfterSaveRef = useRef(onAfterSave)
  useEffect(() => {
    onAfterSaveRef.current = onAfterSave
  }, [onAfterSave])
  return onAfterSaveRef
}

function usePendingContentFlush(options: {
  cancelAutoSave: () => void
  pendingContentRef: MutableRefObject<PendingContent | null>
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
}) {
  const { cancelAutoSave, pendingContentRef, saveDocument, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, canPersistRef, persistenceScopeRef } = options
  const inFlightSaveRef = useRef<InFlightPendingSave | null>(null)

  const flushPending = useCallback(
    async (pathFilter?: string): Promise<boolean> => {
    const pending = pendingContentRef.current
    if (!matchesPendingPath(pending, pathFilter, resolvePath)) return false
    if (!canPersistRef.current) return false

    const inFlightSave = reusableInFlightSave({
      inFlightSave: inFlightSaveRef.current,
      pending,
      pathFilter,
      resolvePath,
    })
    if (inFlightSave) return inFlightSave

    const promise = persistPendingContent({
      pending,
      pendingContentRef,
      saveDocument,
      onBeforePersist,
      onDocumentPersisted,
      resolvePath,
      resolvePathBeforeSave,
      persistenceScopeRef,
    })
    inFlightSaveRef.current = { pending, promise }

    try {
      return await promise
    } finally {
      if (inFlightSaveRef.current?.promise === promise) {
        inFlightSaveRef.current = null
      }
    }
    },
    [
      canPersistRef,
      onBeforePersist,
      onDocumentPersisted,
      pendingContentRef,
      persistenceScopeRef,
      resolvePath,
      resolvePathBeforeSave,
      saveDocument,
    ],
  )
  const completeRecoveredContent = useCallback((snapshot: PendingContent): boolean => {
    if (inFlightSaveRef.current?.pending.path === snapshot.path) return false
    const pending = pendingContentRef.current
    if (pending?.path !== snapshot.path) return true
    if (pending.content !== snapshot.content) return false
    pendingContentRef.current = null
    cancelAutoSave()
    return true
  }, [cancelAutoSave, pendingContentRef])
  return { flushPending, completeRecoveredContent }

}

function useCancelAutoSave(autoSaveTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>) {
  const cancelAutoSave = useCallback(() => {
    if (!autoSaveTimerRef.current) return
    clearTimeout(autoSaveTimerRef.current)
    autoSaveTimerRef.current = null
  }, [autoSaveTimerRef])

  useEffect(() => () => cancelAutoSave(), [cancelAutoSave])
  return cancelAutoSave
}

function usePendingContentScopeReset({
  cancelAutoSave,
  pendingContentRef,
  persistenceScope,
}: {
  cancelAutoSave: () => void
  pendingContentRef: MutableRefObject<PendingContent | null>
  persistenceScope?: PersistenceScope
}) {
  const previousScopeRef = useRef(persistenceScope)

  useLayoutEffect(() => {
    if (previousScopeRef.current === persistenceScope) return
    previousScopeRef.current = persistenceScope
    const pending = pendingContentRef.current
    if (pending && canWriteDocumentPath(pending.path, persistenceScope ?? '')) return
    pendingContentRef.current = null
    cancelAutoSave()
  }, [cancelAutoSave, pendingContentRef, persistenceScope])
}

async function persistUnsavedFallback(options: {
  unsavedFallback?: { path: string; content: string }
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
}): Promise<boolean> {
  const {
  unsavedFallback,
  saveDocument,
  onBeforePersist,
  onDocumentPersisted,
  resolvePath,
  resolvePathBeforeSave,
  persistenceScopeRef,
  } = options
  if (!unsavedFallback) return false
  const targetPath = await persistResolvedContent({
    path: unsavedFallback.path,
    content: unsavedFallback.content,
    saveDocument,
    onBeforePersist,
    resolvePath,
    resolvePathBeforeSave,
    persistenceScopeRef,
  })
  if (targetPath === null) return false
  onDocumentPersisted?.(targetPath, unsavedFallback.content)
  return true
}

function pausedSaveResult({
  canPersistRef,
  pendingContentRef,
  unsavedFallback,
  setToastMessage,
  disabledSaveMessage,
  t,
}: {
  canPersistRef: MutableRefObject<boolean>
  pendingContentRef: MutableRefObject<PendingContent | null>
  unsavedFallback?: { path: string; content: string }
  setToastMessage: EditorSaveConfig['setToastMessage']
  disabledSaveMessage: string
  t: Translator
}): boolean | null {
  if (canPersistRef.current) return null
  const hasUnsavedContent = pendingContentRef.current !== null || unsavedFallback !== undefined
  setToastMessage(hasUnsavedContent ? disabledSaveMessage : t('save.toast.nothingToSave'))
  return !hasUnsavedContent
}

async function persistImmediateSave(options: {
  unsavedFallback?: { path: string; content: string }
  flushPending: (pathFilter?: string) => Promise<boolean>
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
  setToastMessage: EditorSaveConfig['setToastMessage']
  onAfterSave: () => void
  t: Translator
}): Promise<boolean> {
  const { unsavedFallback, flushPending, saveDocument, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, persistenceScopeRef, setToastMessage, onAfterSave, t } = options
  try {
    const saved = await flushPending()
    const savedFallback =
      !saved &&
      (await persistUnsavedFallback({
      unsavedFallback,
      saveDocument,
      onBeforePersist,
      onDocumentPersisted,
      resolvePath,
      resolvePathBeforeSave,
      persistenceScopeRef,
      }))
    setToastMessage(saved || savedFallback ? t('save.toast.saved') : t('save.toast.nothingToSave'))
    onAfterSave()
    return true
  } catch (err) {
    console.error('Save failed:', err)
    setToastMessage(formatSaveFailureMessage(err, t))
    return false
  }
}

function useSavePendingCommands(
  cancelAutoSave: () => void,
  canPersistRef: MutableRefObject<boolean>,
  flushPending: (pathFilter?: string) => Promise<boolean>,
) {
  const savePendingForPath = useCallback(
    (path: string): Promise<boolean> => {
      cancelAutoSave()
      return canPersistRef.current ? flushPending(path) : Promise.resolve(false)
    },
    [canPersistRef, cancelAutoSave, flushPending],
  )
  const savePending = useCallback((): Promise<boolean> => {
    cancelAutoSave()
    return canPersistRef.current ? flushPending() : Promise.resolve(false)
  }, [canPersistRef, cancelAutoSave, flushPending])
  return { savePendingForPath, savePending }
}

function useImmediateSaveCommands(options: {
  pendingContentRef: MutableRefObject<PendingContent | null>
  cancelAutoSave: () => void
  flushPending: (pathFilter?: string) => Promise<boolean>
  setToastMessage: EditorSaveConfig['setToastMessage']
  onAfterSave: () => void
  saveDocument: (path: string, content: string) => Promise<void>
  onBeforePersist?: EditorSaveConfig['onBeforePersist']
  onDocumentPersisted?: EditorSaveConfig['onDocumentPersisted']
  resolvePath?: EditorSaveConfig['resolvePath']
  resolvePathBeforeSave?: EditorSaveConfig['resolvePathBeforeSave']
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
  canPersistRef: MutableRefObject<boolean>
  disabledSaveMessage: string
  t: Translator
}) {
  const { pendingContentRef, cancelAutoSave, flushPending, setToastMessage, onAfterSave, saveDocument, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, persistenceScopeRef, canPersistRef, disabledSaveMessage, t } = options
  const handleSave = useCallback(
    async (unsavedFallback?: { path: string; content: string }): Promise<boolean> => {
    cancelAutoSave()
    const pausedResult = pausedSaveResult({
      canPersistRef,
      pendingContentRef,
      unsavedFallback,
      setToastMessage,
      disabledSaveMessage,
      t,
    })
    if (pausedResult !== null) return pausedResult
    return persistImmediateSave({
      unsavedFallback,
      flushPending,
      saveDocument,
      onBeforePersist,
      onDocumentPersisted,
      resolvePath,
      resolvePathBeforeSave,
      persistenceScopeRef,
      setToastMessage,
      onAfterSave,
      t,
    })
    },
    [
      canPersistRef,
      cancelAutoSave,
      disabledSaveMessage,
      flushPending,
      onAfterSave,
      onBeforePersist,
      onDocumentPersisted,
      pendingContentRef,
      persistenceScopeRef,
      resolvePath,
      resolvePathBeforeSave,
      saveDocument,
      setToastMessage,
      t,
    ],
  )

  const { savePendingForPath, savePending } = useSavePendingCommands(cancelAutoSave, canPersistRef, flushPending)

  return { handleSave, savePendingForPath, savePending }
}

function useContentChangeCommand(options: {
  pendingContentRef: MutableRefObject<PendingContent | null>
  autoSaveTimerRef: MutableRefObject<ReturnType<typeof setTimeout> | null>
  setTabs: EditorSaveConfig['setTabs']
  setToastMessage: EditorSaveConfig['setToastMessage']
  cancelAutoSave: () => void
  flushPending: () => Promise<boolean>
  onAfterSaveRef: MutableRefObject<() => void>
  canPersistRef: MutableRefObject<boolean>
  persistenceScopeRef: MutableRefObject<PersistenceScope | undefined>
  resolvePath?: EditorSaveConfig['resolvePath']
  t: Translator
}) {
  const { pendingContentRef, autoSaveTimerRef, setTabs, setToastMessage, cancelAutoSave, flushPending, onAfterSaveRef, canPersistRef, persistenceScopeRef, resolvePath, t } = options
  return useCallback(
    (path: string, content: string) => {
    const currentPath = resolveBufferedPath(path, resolvePath)
    if (!canWriteDocumentPath(currentPath, persistenceScopeRef.current ?? '')) return
    pendingContentRef.current = { path: currentPath, content }
    applyTabContent(setTabs, currentPath, content)
    cancelAutoSave()
    if (!canPersistRef.current) return
      scheduleAutoSave({
        autoSaveTimerRef,
        flushPending,
        onAfterSaveRef,
        setToastMessage,
        t,
      })
    },
    [
      autoSaveTimerRef,
      canPersistRef,
      cancelAutoSave,
      flushPending,
      onAfterSaveRef,
      pendingContentRef,
      persistenceScopeRef,
      resolvePath,
      setTabs,
      setToastMessage,
      t,
    ],
  )
}

function useEditorSaveCommands(options: EditorSaveCommandsParams) {
  const { pendingContentRef, autoSaveTimerRef, setTabs, setToastMessage, saveDocument, onAfterSave, onAfterSaveRef, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, canPersistRef, persistenceScopeRef, persistenceScope, disabledSaveMessage, t } = options
  const cancelAutoSave = useCancelAutoSave(autoSaveTimerRef)
  const { flushPending, completeRecoveredContent } = usePendingContentFlush({
    cancelAutoSave,
    pendingContentRef,
    saveDocument,
    onBeforePersist,
    onDocumentPersisted,
    resolvePath,
    resolvePathBeforeSave,
    canPersistRef,
    persistenceScopeRef,
  })
  usePendingContentScopeReset({
    cancelAutoSave,
    pendingContentRef,
    persistenceScope,
  })
  const { handleSave, savePendingForPath, savePending } = useImmediateSaveCommands({
    pendingContentRef,
    cancelAutoSave,
    flushPending,
    setToastMessage,
    onAfterSave,
    saveDocument,
    onBeforePersist,
    onDocumentPersisted,
    resolvePath,
    resolvePathBeforeSave,
    persistenceScopeRef,
    canPersistRef,
    disabledSaveMessage,
    t,
  })
  const handleContentChange = useContentChangeCommand({
    pendingContentRef,
    autoSaveTimerRef,
    setTabs,
    setToastMessage,
    cancelAutoSave,
    flushPending: () => flushPending(),
    onAfterSaveRef,
    canPersistRef,
    persistenceScopeRef,
    resolvePath,
    t,
  })

  return { handleSave, handleContentChange, savePendingForPath, savePending, completeRecoveredContent }
}

export function useEditorSave(options: EditorSaveConfig) {
  const { updateDocumentContent, setTabs, setToastMessage, onAfterSave = noop, onBeforePersist, onDocumentPersisted, resolvePath, resolvePathBeforeSave, canPersist = true, persistenceScope, disabledSaveMessage, locale = 'en' } = options
  const pendingContentRef = useRef<{ path: string; content: string } | null>(null)
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const canPersistRef = useLatestValueRef(canPersist)
  const persistenceScopeRef = useLatestValueRef(persistenceScope)
  const t = useMemo(() => createTranslator(locale), [locale])
  const disabledSaveText = disabledSaveMessage ?? t('save.toast.missingSaveTarget')

  const updateTabAndContent = useCallback(
    (path: string, content: string) => {
      if (pendingContentRef.current && !matchesPendingContent(pendingContentRef.current, path, content, resolvePath)) {
      return
    }
    updateDocumentContent(path, content)
    applyTabContent(setTabs, path, content)
    },
    [resolvePath, updateDocumentContent, setTabs],
  )

  const { saveDocument } = useSaveDocument(updateTabAndContent)
  const onAfterSaveRef = useOnAfterSaveRef(onAfterSave)

  return useEditorSaveCommands({
    pendingContentRef,
    autoSaveTimerRef,
    setTabs,
    setToastMessage,
    saveDocument,
    onAfterSave,
    onAfterSaveRef,
    onBeforePersist,
    onDocumentPersisted,
    resolvePath,
    resolvePathBeforeSave,
    canPersistRef,
    persistenceScopeRef,
    persistenceScope,
    disabledSaveMessage: disabledSaveText,
    t,
  })
}
