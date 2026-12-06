import { useMemo } from 'react'
import type { GitRemoteStatus, ModifiedFile } from '../types'
import { autoGitWorkSignature, hasAutoGitWork } from '../utils/autoGitWork'

interface UseAutoGitWorkOptions {
  activeRemoteStatus: GitRemoteStatus | null
  activeDocumentRootPath: string
  modifiedFiles: ModifiedFile[]
  repositoryPaths: string[]
  remoteStatusForRepository: (path: string) => GitRemoteStatus | null
}

interface AutoGitWorkState {
  activitySignature: string
  hasPendingWork: boolean
}

export function useAutoGitWork({
  activeRemoteStatus,
  activeDocumentRootPath,
  modifiedFiles,
  repositoryPaths,
  remoteStatusForRepository,
}: UseAutoGitWorkOptions): AutoGitWorkState {
  const input = useMemo(() => ({
    activeRemoteStatus,
    activeDocumentRootPath,
    modifiedFiles,
    repositoryPaths,
    remoteStatusForRepository,
  }), [
    activeRemoteStatus,
    activeDocumentRootPath,
    modifiedFiles,
    repositoryPaths,
    remoteStatusForRepository,
  ])

  return useMemo(() => ({
    activitySignature: autoGitWorkSignature(input),
    hasPendingWork: hasAutoGitWork(input),
  }), [input])
}
