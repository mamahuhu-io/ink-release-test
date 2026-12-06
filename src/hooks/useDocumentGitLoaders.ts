import { useCallback } from 'react'
import type { GitCommit, GitPushResult } from '../types'
import { commitWithPush, tauriCall } from './fileIndexCommands'

export function useDocumentGitLoaders(documentRootPath: string) {
  const loadGitHistory = useCallback(async (path: string): Promise<GitCommit[]> => {
    try {
      return await tauriCall<GitCommit[]>({
        command: 'get_file_history',
        tauriArgs: { documentRootPath, filePath: path },
        mockArgs: { documentRootPath, filePath: path },
      })
    }
    catch (err) { console.warn('Failed to load git history:', err); return [] }
  }, [documentRootPath])

  const loadDiffAtCommit = useCallback((path: string, commitHash: string): Promise<string> =>
    tauriCall<string>({
      command: 'get_file_diff_at_commit',
      tauriArgs: { documentRootPath, filePath: path, commitHash },
      mockArgs: { documentRootPath, filePath: path, commitHash },
    }), [documentRootPath])

  const loadDiff = useCallback((path: string): Promise<string> =>
    tauriCall<string>({
      command: 'get_file_diff',
      tauriArgs: { documentRootPath, filePath: path },
      mockArgs: { documentRootPath, filePath: path },
    }), [documentRootPath])

  const commitAndPush = useCallback((message: string): Promise<GitPushResult> =>
    commitWithPush({ documentRootPath: documentRootPath, message }), [documentRootPath])

  return { loadGitHistory, loadDiffAtCommit, loadDiff, commitAndPush }
}
