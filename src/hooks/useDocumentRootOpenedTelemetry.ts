import { invoke } from '@tauri-apps/api/core'
import { useEffect, useRef } from 'react'
import { trackEvent } from '../lib/telemetry'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { GitDocumentRootRelation, GitDocumentContext } from '../types'
import type { GitRepoState } from './useGitSetupState'

interface UseDocumentRootOpenedTelemetryArgs {
  entryCount: number
  gitRepoState: GitRepoState
  resolvedPath: string
}

function shouldTrackDocumentRootOpened(
  entryCount: number,
  gitRepoState: GitRepoState,
  resolvedPath: string,
  previousPath: string,
): boolean {
  const hasEntries = entryCount > 0
  const gitStateKnown = gitRepoState !== 'checking'
  const rootChanged = resolvedPath !== previousPath

  return hasEntries && gitStateKnown && rootChanged
}

export function useDocumentRootOpenedTelemetry({
  entryCount,
  gitRepoState,
  resolvedPath,
}: UseDocumentRootOpenedTelemetryArgs): void {
  const openedRootRef = useRef('')

  useEffect(() => {
    if (!shouldTrackDocumentRootOpened(entryCount, gitRepoState, resolvedPath, openedRootRef.current)) return

    openedRootRef.current = resolvedPath
    const trackRoot = async () => {
      const context = await loadGitContextInfo(resolvedPath, gitRepoState)
      trackEvent('document_root_opened', {
        git_root_relation: context.relation,
        has_git: gitRepoState === 'ready' ? 1 : 0,
        file_count: entryCount,
      })
      if (context.failure) {
        trackEvent('git_root_resolution_failed', { reason: context.failure })
      }
    }
    void trackRoot()
  }, [entryCount, gitRepoState, resolvedPath])
}

async function loadGitContextInfo(
  resolvedPath: string,
  gitRepoState: GitRepoState,
): Promise<{ failure: string | null; relation: GitDocumentRootRelation }> {
  if (gitRepoState !== 'ready') return { failure: null, relation: 'none' }
  try {
    const info = isTauri()
      ? await invoke<GitDocumentContext>('get_git_document_context', { documentRootPath: resolvedPath })
      : await mockInvoke<GitDocumentContext>('get_git_document_context', { documentRootPath: resolvedPath })
    return {
      failure: info?.resolutionFailure ?? null,
      relation: info?.rootRelation ?? 'none',
    }
  } catch {
    return { failure: 'command_failed', relation: 'none' }
  }
}
