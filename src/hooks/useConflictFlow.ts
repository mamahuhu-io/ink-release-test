import { useCallback, useEffect, useMemo, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { openLocalFile } from '../utils/url'
import { createTranslator, type AppLocale } from '../lib/i18n'

function tauriCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(cmd, args) : mockInvoke<T>(cmd, args)
}

interface ConflictFlowDeps {
  locale?: AppLocale
  resolvedPath: string
  entries: FileEntry[]
  conflictFiles: string[]
  pausePull: () => void
  resumePull: () => void
  triggerSync: () => void
  reloadDocumentRoot: () => Promise<unknown>
  initConflictFiles: (files: string[]) => void
  openConflictResolver: () => void
  closeConflictResolver: () => void
  onSelectDocument: (entry: FileEntry) => void
  activeTabPath: string | null
  setToastMessage: (msg: string | null) => void
}

async function fetchConflictFiles(documentRootPath: string): Promise<string[]> {
  return tauriCall<string[]>('get_conflict_files', { documentRootPath })
}

async function resolveAndCheck(documentRootPath: string, filePath: string, strategy: 'ours' | 'theirs'): Promise<string[]> {
  const relativePath = filePath.replace(`${documentRootPath}/`, '')
  await tauriCall('git_resolve_conflict', {
    documentRootPath,
    file: relativePath,
    strategy,
  })
  return fetchConflictFiles(documentRootPath)
}

async function commitMergeResolution(documentRootPath: string): Promise<void> {
  await tauriCall('git_commit_conflict_resolution', { documentRootPath })
}

function useOpenConflictFileRef({
  closeConflictResolver,
  entries,
  onSelectDocument,
  resolvedPath,
}: Pick<ConflictFlowDeps, 'closeConflictResolver' | 'entries' | 'onSelectDocument' | 'resolvedPath'>) {
  const openConflictFileRef = useRef<(relativePath: string) => void>(() => {})
  useEffect(() => {
    openConflictFileRef.current = (relativePath: string) => {
      const fullPath = `${resolvedPath}/${relativePath}`
      const entry = entries.find((candidate) => candidate.path === fullPath)
      if (entry) {
        onSelectDocument(entry)
        closeConflictResolver()
      } else {
        openLocalFile(fullPath, resolvedPath)
      }
    }
  }, [closeConflictResolver, entries, onSelectDocument, resolvedPath])
  return openConflictFileRef
}

export function useConflictFlow(options: ConflictFlowDeps) {
  const { resolvedPath, entries, conflictFiles, pausePull, resumePull, triggerSync, reloadDocumentRoot, initConflictFiles, openConflictResolver, closeConflictResolver, onSelectDocument, activeTabPath, setToastMessage } = options
  const { locale = 'en' } = options
  const t = useMemo(() => createTranslator(locale), [locale])
  const openConflictFileRef = useOpenConflictFileRef({ closeConflictResolver, entries, onSelectDocument, resolvedPath })

  const handleOpenConflictResolver = useCallback(async () => {
    let files = conflictFiles
    if (files.length === 0) {
      try {
        files = await fetchConflictFiles(resolvedPath)
      } catch {
        return
      }
      if (files.length === 0) {
        setToastMessage(t('git.conflict.none'))
        return
      }
    }
    pausePull()
    initConflictFiles(files)
    openConflictResolver()
  }, [conflictFiles, resolvedPath, pausePull, initConflictFiles, openConflictResolver, setToastMessage, t])

  const handleCloseConflictResolver = useCallback(() => {
    resumePull()
    closeConflictResolver()
  }, [resumePull, closeConflictResolver])

  const handleResolveConflictInline = useCallback(
    async (filePath: string, strategy: 'ours' | 'theirs') => {
    try {
      const remaining = await resolveAndCheck(resolvedPath, filePath, strategy)
      if (remaining.length === 0) {
        await commitMergeResolution(resolvedPath)
        reloadDocumentRoot()
        triggerSync()
        setToastMessage(t('git.conflict.mergeCommitted'))
      } else {
        reloadDocumentRoot()
        setToastMessage(t(remaining.length === 1 ? 'git.conflict.remaining.one' : 'git.conflict.remaining.many', { count: remaining.length }))
      }
    } catch (err) {
      setToastMessage(t('git.conflict.resolveFailed', { error: String(err) }))
    }
    },
    [resolvedPath, reloadDocumentRoot, triggerSync, setToastMessage, t],
  )

  const handleKeepMine = useCallback(
    (path: string) => handleResolveConflictInline(path, 'ours'),
    [handleResolveConflictInline],
  )
  const handleKeepTheirs = useCallback(
    (path: string) => handleResolveConflictInline(path, 'theirs'),
    [handleResolveConflictInline],
  )

  const isConflicted = !!activeTabPath && conflictFiles.some((f) => activeTabPath.endsWith(f))

  return {
    openConflictFileRef,
    handleOpenConflictResolver,
    handleCloseConflictResolver,
    handleKeepMine,
    handleKeepTheirs,
    isConflicted,
  }
}
