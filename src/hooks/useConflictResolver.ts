import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { createTranslator, type AppLocale } from '../lib/i18n'

type Translator = ReturnType<typeof createTranslator>

function tauriCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(cmd, args) : mockInvoke<T>(cmd, args)
}

export type FileResolution = 'ours' | 'theirs' | 'manual' | null

export interface ConflictFileState {
  file: string
  resolution: FileResolution
  resolving: boolean
}

type ConflictStrategy = Exclude<FileResolution, 'manual' | null>
type SetConflictFileStates = Dispatch<SetStateAction<ConflictFileState[]>>
type SetConflictError = Dispatch<SetStateAction<string | null>>

interface UseConflictResolverConfig {
  locale?: AppLocale
  documentRootPath: string
  onResolved: () => void
  onToast: (msg: string) => void
  onOpenFile: (relativePath: string) => void
}

function initialConflictFileState(file: string): ConflictFileState {
  return { file, resolution: null, resolving: false }
}

function updateConflictFile(
  states: ConflictFileState[],
  file: string,
  patch: Partial<ConflictFileState>,
): ConflictFileState[] {
  return states.map((state) => state.file === file ? { ...state, ...patch } : state)
}

function useResolveConflictFile(
  documentRootPath: string,
  setFileStates: SetConflictFileStates,
  setError: SetConflictError,
  t: Translator,
): (file: string, strategy: ConflictStrategy) => Promise<void> {
  return useCallback(async (file: string, strategy: ConflictStrategy) => {
    setFileStates((prev) => updateConflictFile(prev, file, { resolving: true }))
    setError(null)

    try {
      await tauriCall<void>('git_resolve_conflict', { documentRootPath, file, strategy })
      setFileStates((prev) => updateConflictFile(prev, file, { resolution: strategy, resolving: false }))
    } catch (err) {
      setFileStates((prev) => updateConflictFile(prev, file, { resolving: false }))
      setError(t('git.conflict.fileResolveFailed', { file, error: String(err) }))
    }
  }, [setError, setFileStates, documentRootPath, t])
}

function useOpenConflictFile(
  onOpenFile: UseConflictResolverConfig['onOpenFile'],
  setFileStates: SetConflictFileStates,
): (file: string) => void {
  return useCallback((file: string) => {
    onOpenFile(file)
    setFileStates((prev) => updateConflictFile(prev, file, { resolution: 'manual' }))
  }, [onOpenFile, setFileStates])
}

function useCommitConflictResolution(options: {
  allResolved: boolean
  committing: boolean
  onResolved: UseConflictResolverConfig['onResolved']
  onToast: UseConflictResolverConfig['onToast']
  setCommitting: Dispatch<SetStateAction<boolean>>
  setError: SetConflictError
  documentRootPath: string
  t: Translator
}): () => Promise<void> {
  const {
    allResolved,
    committing,
    onResolved,
    onToast,
    setCommitting,
    setError,
    documentRootPath,
    t,
  } = options
  return useCallback(async () => {
    if (!allResolved || committing) return
    setCommitting(true)
    setError(null)

    try {
      await tauriCall<string>('git_commit_conflict_resolution', { documentRootPath })
      onResolved()
      onToast(t('git.conflict.syncResumed'))
    } catch (err) {
      setError(t('git.conflict.commitFailed', { error: String(err) }))
    } finally {
      setCommitting(false)
    }
  }, [allResolved, committing, onResolved, onToast, setCommitting, setError, documentRootPath, t])
}

export function useConflictResolver({
  locale = 'en',
  documentRootPath,
  onResolved,
  onToast,
  onOpenFile,
}: UseConflictResolverConfig) {
  const t = useMemo(() => createTranslator(locale), [locale])
  const [fileStates, setFileStates] = useState<ConflictFileState[]>([])
  const [committing, setCommitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const initFiles = useCallback((files: string[]) => {
    setFileStates(files.map(initialConflictFileState))
    setError(null)
    setCommitting(false)
  }, [])

  const resolveFile = useResolveConflictFile(documentRootPath, setFileStates, setError, t)
  const openInEditor = useOpenConflictFile(onOpenFile, setFileStates)

  const allResolved = fileStates.length > 0 && fileStates.every(f => f.resolution !== null)
  const anyResolving = fileStates.some(f => f.resolving)
  const commitResolution = useCommitConflictResolution({
    allResolved,
    committing,
    onResolved,
    onToast,
    setCommitting,
    setError,
    documentRootPath,
    t,
  })

  return {
    fileStates,
    committing,
    error,
    allResolved,
    anyResolving,
    initFiles,
    resolveFile,
    openInEditor,
    commitResolution,
  }
}
