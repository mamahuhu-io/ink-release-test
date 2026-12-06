import { startTransition, useCallback, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { trackEvent } from '../lib/telemetry'
import { createTranslator, type AppLocale } from '../lib/i18n'

type Translator = ReturnType<typeof createTranslator>

interface ConfirmDeleteState {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
}

interface UseDeleteActionsInput {
  locale?: AppLocale
  /** Called to deselect the note if it is currently open. */
  onDeselectDocument: (path: string) => void
  removeEntry: (path: string) => void
  removeEntries?: (paths: string[]) => void
  resolveDocumentRootPathForPath?: (path: string) => string | null | undefined
  refreshModifiedFiles: () => Promise<unknown> | undefined
  reloadDocumentRoot: () => Promise<unknown> | undefined
  setToastMessage: (msg: string | null) => void
}

interface DeleteCommandBatch {
  paths: string[]
  documentRootPath?: string
}

const buildDeleteProgressMessage = (t: Translator, count: number): string => (
  t(count === 1 ? 'document.delete.progress.one' : 'document.delete.progress.many', { count })
)

const buildDeleteFailureMessage = (t: Translator, error: unknown, count: number): string => (
  t(count === 1 ? 'document.delete.failure.one' : 'document.delete.failure.many', { count, error: String(error) })
)

const buildPartialDeleteMessage = (t: Translator, deletedCount: number, requestedCount: number): string => {
  if (deletedCount === 0) {
    return t(requestedCount === 1 ? 'document.delete.reloaded.one' : 'document.delete.reloaded.many', { count: requestedCount })
  }
  return t('document.delete.partial', { deletedCount, requestedCount })
}

const deleteCommandArgs = ({ paths, documentRootPath }: DeleteCommandBatch): { paths: string[]; documentRootPath?: string } => (
  documentRootPath ? { paths, documentRootPath } : { paths }
)

function groupDeletePathsByDocumentRoot(
  paths: string[],
  resolveDocumentRootPathForPath?: (path: string) => string | null | undefined,
): DeleteCommandBatch[] {
  if (!resolveDocumentRootPathForPath) return [{ paths }]

  const batches = new Map<string, DeleteCommandBatch>()
  for (const path of paths) {
    const documentRootPath = resolveDocumentRootPathForPath(path)?.trim() || undefined
    const key = documentRootPath ?? ''
    const batch = batches.get(key)
    if (batch) {
      batch.paths.push(path)
      continue
    }
    batches.set(key, { paths: [path], documentRootPath })
  }

  return [...batches.values()]
}

async function runDeleteCommand(
  paths: string[],
  resolveDocumentRootPathForPath?: (path: string) => string | null | undefined,
): Promise<string[]> {
  const batches = groupDeletePathsByDocumentRoot(paths, resolveDocumentRootPathForPath)
  const deletedGroups = await Promise.all(batches.map((batch) => (
    isTauri()
      ? invoke<string[]>("batch_delete_documents_async", deleteCommandArgs(batch))
      : mockInvoke<string[]>("batch_delete_documents", deleteCommandArgs(batch))
  )))
  return deletedGroups.flat()
}

function useDeleteRunner(options: UseDeleteActionsInput, t: Translator) {
  const {
    onDeselectDocument,
    removeEntry,
    removeEntries,
    resolveDocumentRootPathForPath,
    refreshModifiedFiles,
    reloadDocumentRoot,
    setToastMessage,
  } = options
  const [pendingDeleteCount, setPendingDeleteCount] = useState(0)

  const reconcileDeleteFailure = useCallback(async () => {
    await Promise.allSettled([
      Promise.resolve(reloadDocumentRoot()),
      Promise.resolve(refreshModifiedFiles()),
    ])
  }, [refreshModifiedFiles, reloadDocumentRoot])

  const optimisticallyRemoveEntries = useCallback((paths: string[]) => {
    startTransition(() => {
      for (const path of paths) onDeselectDocument(path)
      if (removeEntries) {
        removeEntries(paths)
        return
      }
      for (const path of paths) removeEntry(path)
    })
  }, [onDeselectDocument, removeEntries, removeEntry])

  const deleteDocumentsFromDisk = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return 0

    setPendingDeleteCount((count) => count + paths.length)
    setToastMessage(buildDeleteProgressMessage(t, paths.length))
    optimisticallyRemoveEntries(paths)

    try {
      const deletedPaths = await runDeleteCommand(paths, resolveDocumentRootPathForPath)
      const deletedCount = deletedPaths.length

      if (deletedCount > 0) {
        trackEvent('note_deleted')
      }

      if (deletedCount !== paths.length) {
        await reconcileDeleteFailure()
        setToastMessage(buildPartialDeleteMessage(t, deletedCount, paths.length))
        return deletedCount
      }

      await Promise.resolve(refreshModifiedFiles())
      setToastMessage(buildDeleteSuccessMessage(t, deletedCount))
      return deletedCount
    } catch (e) {
      await reconcileDeleteFailure()
      setToastMessage(buildDeleteFailureMessage(t, e, paths.length))
      return 0
    } finally {
      setPendingDeleteCount((count) => Math.max(0, count - paths.length))
    }
  }, [optimisticallyRemoveEntries, reconcileDeleteFailure, refreshModifiedFiles, resolveDocumentRootPathForPath, setToastMessage, t])

  const deleteDocumentFromDisk = useCallback(async (path: string) => {
    const deletedCount = await deleteDocumentsFromDisk([path])
    return deletedCount === 1
  }, [deleteDocumentsFromDisk])

  return {
    deleteDocumentFromDisk,
    deleteDocumentsFromDisk,
    pendingDeleteCount,
  }
}

function buildDeleteSuccessMessage(t: Translator, count: number): string {
  return t(count === 1 ? 'document.delete.success.one' : 'document.delete.success.many', { count })
}

export function useDeleteActions(options: UseDeleteActionsInput) {
  const { locale = 'en' } = options
  const t = useMemo(() => createTranslator(locale), [locale])
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteState | null>(null)
  const {
    deleteDocumentFromDisk,
    deleteDocumentsFromDisk,
    pendingDeleteCount,
  } = useDeleteRunner(options, t)

  const handleDeleteDocument = useCallback(async (path: string) => {
    setConfirmDelete({
      title: t('document.delete.confirm.title'),
      message: t('document.delete.confirm.body'),
      onConfirm: async () => {
        setConfirmDelete(null)
        await deleteDocumentFromDisk(path)
      },
    })
  }, [deleteDocumentFromDisk, t])

  const handleBulkDeletePermanently = useCallback((paths: string[]) => {
    const count = paths.length
    setConfirmDelete({
      title: t(count === 1 ? 'document.delete.confirmMany.title.one' : 'document.delete.confirmMany.title.many', { count }),
      message: t(count === 1 ? 'document.delete.confirmMany.body.one' : 'document.delete.confirmMany.body.many', { count }),
      onConfirm: async () => {
        setConfirmDelete(null)
        await deleteDocumentsFromDisk(paths)
      },
    })
  }, [deleteDocumentsFromDisk, t])

  return {
    confirmDelete,
    pendingDeleteCount,
    setConfirmDelete,
    deleteDocumentFromDisk,
    handleDeleteDocument,
    handleBulkDeletePermanently,
  }
}
