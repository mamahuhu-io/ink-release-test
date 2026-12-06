import { useCallback, useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { GitRemoteStatus } from '../types'
import { REQUEST_ADD_REMOTE_EVENT } from '../utils/addRemoteEvents'

function tauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

async function readRemoteStatus(repositoryPath: string): Promise<GitRemoteStatus | null> {
  try {
    return await tauriCall<GitRemoteStatus>('git_remote_status', { documentRootPath: repositoryPath })
  } catch (error) {
    void error
    return null
  }
}

interface UseStatusBarAddRemoteOptions {
  repositoryPath: string
  hasGitRepository: boolean
  remoteStatus?: GitRemoteStatus | null
  onAddRemote?: () => void
}

interface StatusBarAddRemoteState {
  openAddRemote: () => Promise<void>
  closeAddRemote: () => void
  showAddRemote: boolean
  visibleRemoteStatus: GitRemoteStatus | null
  handleRemoteConnected: (message: string) => Promise<void>
}

interface RemoteStatusOverride {
  repositoryPath: string
  status: GitRemoteStatus | null
}

export function useStatusBarAddRemote({
  repositoryPath,
  hasGitRepository,
  remoteStatus,
  onAddRemote,
}: UseStatusBarAddRemoteOptions): StatusBarAddRemoteState {
  const [showAddRemote, setShowAddRemote] = useState(false)
  const [remoteStatusOverride, setRemoteStatusOverride] = useState<RemoteStatusOverride | null>(null)

  const refreshRemoteStatus = useCallback(async () => {
    const latestStatus = await readRemoteStatus(repositoryPath)
    if (latestStatus) {
      setRemoteStatusOverride({ repositoryPath, status: latestStatus })
    }
    return latestStatus
  }, [repositoryPath])

  const openAddRemote = useCallback(async () => {
    if (onAddRemote) {
      onAddRemote()
      return
    }

    if (!hasGitRepository) return

    const latestStatus = await refreshRemoteStatus()
    if (latestStatus?.hasRemote) {
      setShowAddRemote(false)
      return
    }

    setShowAddRemote(true)
  }, [hasGitRepository, onAddRemote, refreshRemoteStatus])

  const closeAddRemote = useCallback(() => {
    setShowAddRemote(false)
  }, [])

  const handleRemoteConnected = useCallback(async (message: string) => {
    void message
    await refreshRemoteStatus()
  }, [refreshRemoteStatus])

  useEffect(() => {
    const handleRequest = () => {
      void openAddRemote()
    }

    window.addEventListener(REQUEST_ADD_REMOTE_EVENT, handleRequest)
    return () => { window.removeEventListener(REQUEST_ADD_REMOTE_EVENT, handleRequest); }
  }, [openAddRemote])

  const visibleRemoteStatus = useMemo(
    () => (
      remoteStatusOverride?.repositoryPath === repositoryPath
        ? remoteStatusOverride.status
        : remoteStatus ?? null
    ),
    [remoteStatus, remoteStatusOverride, repositoryPath],
  )

  return {
    openAddRemote,
    closeAddRemote,
    showAddRemote,
    visibleRemoteStatus,
    handleRemoteConnected,
  }
}
