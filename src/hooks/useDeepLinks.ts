import { deepLinkBuildErrorMessage, deepLinkOpenErrorMessage } from './deepLinkErrorMessages'
import {
  createDeepLinkRouteChannel, navigationKey, requestPeerDeepLinkRoute, routeRequestFromMessage,
  type DeepLinkRouteMessage, type PendingNavigation, type PendingPeerRoute,
} from './deepLinkPeerRouting'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AppLocale } from '../lib/i18n'
import { translate } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import { isTauri } from '../mock-tauri/index'
import type { FileEntry } from '../types'
import { writeClipboardText } from '../utils/clipboardText'
import {
  buildInkDeepLinkForEntry,
  relativePathForDocumentRootItem,
  resolveInkDeepLink,
  type DeepLinkDocumentRoot,
  type ResolvedInkDeepLink,
} from '../utils/deepLinks'
import { filePathsMatch } from '../utils/filePathIdentity'
import { cleanupTauriEventListener, type TauriUnlisten } from '../utils/tauriEventCleanup'
import { documentRootPathForEntry } from '../utils/workspaces'

interface UseDeepLinksConfig {
  activeEntry: FileEntry | null
  currentDocumentRootPath: string
  enabled: boolean
  entries: FileEntry[]
  isDocumentContentLoading: boolean
  locale?: AppLocale
  onSelectDocument: (entry: FileEntry) => Promise<void> | void
  onSwitchDocumentRoot: (path: string) => void
  reloadDocumentRoot: () => Promise<FileEntry[]>
  setToastMessage: (message: string) => void
  documentRootListLoaded: boolean
  documentRoots: DeepLinkDocumentRoot[]
}

function errorDetail(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function focusCurrentWindow(): void {
  if (typeof window !== 'undefined') window.focus?.()
  if (!isTauri()) return

  void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().setFocus()).catch(() => {})
}

function findEntryForDeepLink(entries: readonly FileEntry[], request: PendingNavigation): FileEntry | undefined {
  return entries.find((entry) => {
    const relativePath = relativePathForDocumentRootItem({
      itemPath: entry.path,
      documentRootPath: request.documentRoot.path,
    })
    return filePathsMatch(relativePath, request.relativePath)
  })
}

function useDeepLinkDocumentRoots(documentRoots: DeepLinkDocumentRoot[], currentDocumentRootPath: string): DeepLinkDocumentRoot[] {
  return useMemo(() => {
    if (documentRoots.some((documentRoot) => filePathsMatch(documentRoot.path, currentDocumentRootPath))) return documentRoots
    return [...documentRoots, { label: 'Current Folder', path: currentDocumentRootPath }]
  }, [currentDocumentRootPath, documentRoots])
}

interface DeepLinkResolverConfig {
  currentDocumentRootPath: string
  enabled: boolean
  knownDocumentRoots: DeepLinkDocumentRoot[]
  locale: AppLocale
  onSwitchDocumentRoot: (path: string) => void
  pendingUrl: string | null
  setPendingNavigation: (request: PendingNavigation | null) => void
  setPendingUrl: (url: string | null) => void
  setToastMessage: (message: string) => void
  documentRootListLoaded: boolean
}

function useDeepLinkResolver(options: DeepLinkResolverConfig) {
  const {
    currentDocumentRootPath,
    enabled,
    knownDocumentRoots,
    locale,
    onSwitchDocumentRoot,
    pendingUrl,
    setPendingNavigation,
    setPendingUrl,
    setToastMessage,
    documentRootListLoaded,
  } = options
  const peerRouteRef = useRef<PendingPeerRoute | null>(null)
  const openResolvedDeepLink = useCallback(
    (request: Extract<ResolvedInkDeepLink, { ok: true }>) => {
    const nextNavigation = {
      absolutePath: request.absolutePath,
      relativePath: request.relativePath,
      documentRoot: request.documentRoot,
    }
    setPendingNavigation(nextNavigation)
    if (filePathsMatch(currentDocumentRootPath, request.documentRoot.path)) return

    peerRouteRef.current?.cancel()
    peerRouteRef.current = requestPeerDeepLinkRoute({
      onClaimed: () => {
        setPendingNavigation(null)
        peerRouteRef.current = null
      },
      onUnclaimed: () => {
        onSwitchDocumentRoot(request.documentRoot.path)
        peerRouteRef.current = null
      },
      request: nextNavigation,
    })
    },
    [currentDocumentRootPath, onSwitchDocumentRoot, setPendingNavigation],
  )

  useEffect(
    () => () => {
    peerRouteRef.current?.cancel()
    peerRouteRef.current = null
    },
    [],
  )

  useEffect(() => {
    if (!enabled || !pendingUrl || !documentRootListLoaded) return

    const resolved = resolveInkDeepLink({
      rawUrl: pendingUrl,
      documentRoots: knownDocumentRoots,
    })
    setPendingUrl(null)
    if (!resolved.ok) {
      setToastMessage(deepLinkOpenErrorMessage(resolved.error, locale))
      trackEvent('deep_link_opened', {
        outcome: 'failed',
        reason: resolved.error,
      })
      return
    }

    openResolvedDeepLink(resolved)
  }, [enabled, knownDocumentRoots, locale, openResolvedDeepLink, pendingUrl, setPendingUrl, setToastMessage, documentRootListLoaded])
}

function useDeepLinkPeerRouteListener({
  currentDocumentRootPath,
  enabled,
  setPendingNavigation,
}: {
  currentDocumentRootPath: string
  enabled: boolean
  setPendingNavigation: (request: PendingNavigation | null) => void
}) {
  useEffect(() => {
    if (!enabled) return undefined
    const channel = createDeepLinkRouteChannel()
    if (!channel) return undefined

    channel.onmessage = (event) => {
      const message = routeRequestFromMessage(event.data)
      if (!message || !filePathsMatch(currentDocumentRootPath, message.request.documentRoot.path)) return

      setPendingNavigation(message.request)
      channel.postMessage({
        type: 'ink-deep-link-route-claimed',
        id: message.id,
      } satisfies DeepLinkRouteMessage)
      focusCurrentWindow()
    }

    return () => channel.close()
  }, [currentDocumentRootPath, enabled, setPendingNavigation])
}

interface DeepLinkNavigationConfig {
  currentDocumentRootPath: string
  enabled: boolean
  entries: FileEntry[]
  isDocumentContentLoading: boolean
  locale: AppLocale
  onSelectDocument: (entry: FileEntry) => Promise<void> | void
  pendingNavigation: PendingNavigation | null
  reloadDocumentRoot: () => Promise<FileEntry[]>
  setPendingNavigation: (request: PendingNavigation | null) => void
  setToastMessage: (message: string) => void
}

interface DeepLinkEntrySelectionInput {
  entries: FileEntry[]
  onSelectDocument: (entry: FileEntry) => Promise<void> | void
  pendingNavigation: PendingNavigation
  reloadDocumentRoot: () => Promise<FileEntry[]>
}

async function selectDeepLinkEntry({
  entries,
  onSelectDocument,
  pendingNavigation,
  reloadDocumentRoot,
}: DeepLinkEntrySelectionInput): Promise<boolean> {
  const existingEntry = findEntryForDeepLink(entries, pendingNavigation)
  if (existingEntry) {
    await onSelectDocument(existingEntry)
    return true
  }

  const freshEntries = await reloadDocumentRoot()
  const freshEntry = findEntryForDeepLink(freshEntries, pendingNavigation)
  if (!freshEntry) return false

  await onSelectDocument(freshEntry)
  return true
}

function readyPendingNavigation({
  currentDocumentRootPath,
  enabled,
  isDocumentContentLoading,
  pendingNavigation,
}: Pick<
  DeepLinkNavigationConfig,
  'currentDocumentRootPath' | 'enabled' | 'isDocumentContentLoading' | 'pendingNavigation'
>): PendingNavigation | null {
  if (!enabled || !pendingNavigation || isDocumentContentLoading) return null
  return filePathsMatch(currentDocumentRootPath, pendingNavigation.documentRoot.path) ? pendingNavigation : null
}

function useDeepLinkNavigation(options: DeepLinkNavigationConfig) {
  const {
    currentDocumentRootPath,
    enabled,
    entries,
    isDocumentContentLoading,
    locale,
    onSelectDocument,
    pendingNavigation,
    reloadDocumentRoot,
    setPendingNavigation,
    setToastMessage,
  } = options
  const activeAttemptRef = useRef<string | null>(null)

  useEffect(() => {
    const request = readyPendingNavigation({
      currentDocumentRootPath,
      enabled,
      isDocumentContentLoading,
      pendingNavigation,
    })
    if (!request) return

    const key = navigationKey(request)
    if (activeAttemptRef.current === key) return
    activeAttemptRef.current = key

    const run = async () => {
      const selected = await selectDeepLinkEntry({
        entries,
        onSelectDocument,
        pendingNavigation: request,
        reloadDocumentRoot,
      })
      if (selected) {
        setPendingNavigation(null)
        trackEvent('deep_link_opened', { outcome: 'success' })
        return
      }

      setPendingNavigation(null)
      setToastMessage(deepLinkOpenErrorMessage('missing_file', locale))
      trackEvent('deep_link_opened', {
        outcome: 'failed',
        reason: 'missing_file',
      })
    }

    void run()
      .catch((error) => {
        setPendingNavigation(null)
        setToastMessage(
          translate(locale, 'deepLinks.error.openFailed', {
            detail: errorDetail(error),
          }),
        )
        trackEvent('deep_link_opened', {
          outcome: 'failed',
          reason: 'open_failed',
        })
      })
      .finally(() => {
        if (activeAttemptRef.current === key) activeAttemptRef.current = null
      })
  }, [
    currentDocumentRootPath,
    enabled,
    entries,
    isDocumentContentLoading,
    locale,
    onSelectDocument,
    pendingNavigation,
    reloadDocumentRoot,
    setToastMessage,
    setPendingNavigation,
  ])
}

function usePendingDeepLinkUrl(setPendingUrl: (url: string | null) => void) {
  return useCallback(
    (url: string) => {
    setPendingUrl(url)
    },
    [setPendingUrl],
  )
}

function latestDeepLinkUrl(urls: string[] | null | undefined): string | null {
  // File URLs belong to the native document queue, including mixed OS batches.
  return urls?.filter(url => !/^file:/iu.test(url)).at(-1) ?? null
}

function queueLatestDeepLinkUrl(urls: string[] | null | undefined, setPendingUrl: (url: string | null) => void) {
  const url = latestDeepLinkUrl(urls)
  if (url) setPendingUrl(url)
}

interface DeepLinkListenerState {
  disposed: boolean
}

async function installTauriDeepLinkListener({
  listenerState,
  setPendingUrl,
}: {
  listenerState: DeepLinkListenerState
  setPendingUrl: (url: string | null) => void
}): Promise<() => void> {
  const { getCurrent, onOpenUrl } = await import('@tauri-apps/plugin-deep-link')
  queueLatestDeepLinkUrl(await getCurrent(), (url) => {
    if (!listenerState.disposed) setPendingUrl(url)
  })

  const stopListening = await onOpenUrl((urls) => {
    queueLatestDeepLinkUrl(urls, setPendingUrl)
  })
  if (!listenerState.disposed) return stopListening

  cleanupTauriEventListener(stopListening)
  return () => {}
}

function useTauriDeepLinkListener({
  enabled,
  setPendingUrl,
}: {
  enabled: boolean
  setPendingUrl: (url: string | null) => void
}) {
  useEffect(() => {
    if (!enabled || !isTauri()) return undefined

    const listenerState = { disposed: false }
    let unlisten: TauriUnlisten | null = null

    installTauriDeepLinkListener({ listenerState, setPendingUrl })
      .then((stopListening) => {
        unlisten = stopListening
      })
      .catch((error) => {
        console.warn('[deep-link] Failed to install listener:', error)
      })

    return () => {
      listenerState.disposed = true
      cleanupTauriEventListener(unlisten)
    }
  }, [enabled, setPendingUrl])
}

function useDeepLinkTestBridge({ enabled, openDeepLink }: { enabled: boolean; openDeepLink: (url: string) => void }) {
  useEffect(() => {
    if (!enabled) return undefined
    window.__inkTest = {
      ...window.__inkTest,
      openDeepLink,
    }
    return () => {
      if (window.__inkTest?.openDeepLink === openDeepLink) {
        delete window.__inkTest.openDeepLink
      }
    }
  }, [enabled, openDeepLink])
}

interface DeepLinkCopyActionsConfig {
  activeEntry: FileEntry | null
  currentDocumentRootPath: string
  entries: FileEntry[]
  knownDocumentRoots: DeepLinkDocumentRoot[]
  locale: AppLocale
  setToastMessage: (message: string) => void
}

function useDeepLinkCopyActions({
  activeEntry,
  currentDocumentRootPath,
  entries,
  knownDocumentRoots,
  locale,
  setToastMessage,
}: DeepLinkCopyActionsConfig) {
  const copyEntryDeepLink = useCallback(
    (entry: FileEntry) => {
    const documentRootPath = documentRootPathForEntry(entry, currentDocumentRootPath)
      const result = buildInkDeepLinkForEntry({
        entry,
        documentRootPath,
        documentRoots: knownDocumentRoots,
      })
    if (!result.ok) {
      setToastMessage(deepLinkBuildErrorMessage(result.error, locale))
        trackEvent('deep_link_copied', {
          outcome: 'failed',
          reason: result.error,
        })
      return
    }

    void writeClipboardText(result.url)
      .then(() => {
        setToastMessage(translate(locale, 'deepLinks.copied'))
        trackEvent('deep_link_copied', { outcome: 'success' })
      })
      .catch((error) => {
          setToastMessage(
            translate(locale, 'deepLinks.error.copyFailed', {
              detail: errorDetail(error),
            }),
          )
          trackEvent('deep_link_copied', {
            outcome: 'failed',
            reason: 'clipboard_failed',
          })
      })
    },
    [currentDocumentRootPath, knownDocumentRoots, locale, setToastMessage],
  )

  const copyPathDeepLink = useCallback(
    (path: string) => {
    const entry = entries.find((candidate) => filePathsMatch(candidate.path, path))
    if (!entry) {
      setToastMessage(deepLinkOpenErrorMessage('missing_file', locale))
      return
    }
    copyEntryDeepLink(entry)
    },
    [copyEntryDeepLink, entries, locale, setToastMessage],
  )

  const copyActiveDeepLink = useCallback(() => {
    if (!activeEntry) return
    copyEntryDeepLink(activeEntry)
  }, [activeEntry, copyEntryDeepLink])

  return {
    copyActiveDeepLink,
    copyEntryDeepLink,
    copyPathDeepLink,
  }
}

export function useDeepLinks(options: UseDeepLinksConfig) {
  const {
    activeEntry,
    currentDocumentRootPath,
    enabled,
    entries,
    locale = 'en',
    setToastMessage,
    documentRoots,
  } = options
  const knownDocumentRoots = useDeepLinkDocumentRoots(documentRoots, currentDocumentRootPath)
  const [pendingUrl, setPendingUrl] = useState<string | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation | null>(null)

  useDeepLinkResolver({
    ...options,
    knownDocumentRoots,
    locale,
    pendingUrl,
    setPendingNavigation,
    setPendingUrl,
    setToastMessage,
  })
  useDeepLinkPeerRouteListener({
    currentDocumentRootPath,
    enabled,
    setPendingNavigation,
  })
  useDeepLinkNavigation({
    ...options,
    locale,
    pendingNavigation,
    setPendingNavigation,
    setToastMessage,
  })

  const openDeepLink = usePendingDeepLinkUrl(setPendingUrl)
  useTauriDeepLinkListener({ enabled, setPendingUrl })
  useDeepLinkTestBridge({ enabled, openDeepLink })

  return {
    ...useDeepLinkCopyActions({
      activeEntry,
      currentDocumentRootPath,
      entries,
      knownDocumentRoots,
      locale,
      setToastMessage,
    }),
    openDeepLink,
  }
}
