import { useCallback, useMemo } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { translate, type AppLocale } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { GitRemoteStatus, FileEntry } from '../types'
import { writeClipboardText } from '../utils/clipboardText'
import { documentRootPathForEntry } from '../utils/workspaces'

interface UseDocumentGitUrlsConfig {
  documentRootPath: string
  locale?: AppLocale
  remoteStatusForRepository: (path: string) => GitRemoteStatus | null
  setToastMessage: (message: string) => void
}

function tauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

function errorDetail(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function hasRemote(remoteStatus: GitRemoteStatus | null): boolean {
  return remoteStatus?.hasRemote === true
}

async function loadDocumentGitUrl(documentRootPath: string, filePath: string): Promise<string | null> {
  return tauriCall<string | null>('git_file_url', { documentRootPath, filePath })
}

export function useDocumentGitUrls({
  documentRootPath,
  locale = 'en',
  remoteStatusForRepository,
  setToastMessage,
}: UseDocumentGitUrlsConfig) {
  const canCopyEntryGitUrl = useCallback((entry: FileEntry) => (
    hasRemote(remoteStatusForRepository(documentRootPathForEntry(entry, documentRootPath)))
  ), [documentRootPath, remoteStatusForRepository])

  const copyEntryGitUrl = useCallback((entry: FileEntry) => {
    const entryDocumentRootPath = documentRootPathForEntry(entry, documentRootPath)
    if (!hasRemote(remoteStatusForRepository(entryDocumentRootPath))) return

    void loadDocumentGitUrl(entryDocumentRootPath, entry.path)
      .then((url) => {
        if (!url) {
          setToastMessage(translate(locale, 'document.gitUrl.error.unavailable'))
          trackEvent('note_git_url_copied', { outcome: 'failed', reason: 'unavailable' })
          return
        }

        return writeClipboardText(url).then(() => {
          setToastMessage(translate(locale, "documentGitUrls.copied"))
          trackEvent('note_git_url_copied', { outcome: 'success' })
        })
      })
      .catch((error: unknown) => {
        setToastMessage(translate(locale, "documentGitUrls.error.copyFailed", { detail: errorDetail(error) }))
        trackEvent('note_git_url_copied', { outcome: 'failed', reason: 'copy_failed' })
      })
  }, [documentRootPath, locale, remoteStatusForRepository, setToastMessage])

  return useMemo(() => ({
    canCopyEntryGitUrl,
    copyEntryGitUrl,
  }), [canCopyEntryGitUrl, copyEntryGitUrl])
}
