import { useCallback, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { DeletedDocumentEntry } from '../components/document-list/documentListUtils'
import { extractDeletedContentFromDiff } from '../components/document-list/documentListUtils'
import type { CommitDiffRequest } from './useDiffMode'
import type { GitCommit, ModifiedFile, DocumentNavigationSelection, FileEntry } from '../types'
import { filenameStemToTitle } from '../utils/documentTitle'
import { documentRootPathForEntry } from '../utils/workspaces'

type AppTab = {
  entry: FileEntry
  content: string
}

interface GitFileWorkflowParams {
  activeTabPath: string | null
  allGitModifiedFiles: ModifiedFile[]
  changesRepositoryPath: string
  effectiveSelection: DocumentNavigationSelection
  entriesByPath: Map<string, FileEntry>
  historyRepositoryPath: string
  loadModifiedFilesForRepository: (documentRootPath: string, options?: { includeStats?: boolean }) => Promise<unknown>
  onCloseAllTabs: () => void
  onOpenTabWithContent: (entry: DeletedDocumentEntry, content: string) => void
  onReplaceActiveTab: (entry: FileEntry) => Promise<unknown> | unknown
  onSelectDocument: (entry: FileEntry) => Promise<unknown> | unknown
  reloadDocumentRoot: () => Promise<FileEntry[]>
  resolvedPath: string
  selectedChangesModifiedFiles: ModifiedFile[]
  setToastMessage: (message: string) => void
  tabs: AppTab[]
  documentEntries: FileEntry[]
  visibleEntries: FileEntry[]
}

interface QueuedDiffRequest {
  pendingDiffRequest: CommitDiffRequest | null
  queuePendingDiff: (path: string, commitHash?: string) => void
  handlePendingDiffHandled: (requestId: number) => void
}

const DELETED_DOCUMENT_PREVIEW_DEFAULTS = {
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: null,
  createdAt: null,
  fileSize: 0,
  snippet: '',
  wordCount: 0,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  sidebarLabel: null,
  template: null,
  sort: null,
  view: null,
  visible: null,
  organized: false,
  favorite: false,
  favoriteIndex: null,
  listPropertiesDisplay: [],
  outgoingLinks: [],
  properties: {},
  hasH1: true,
  fileKind: 'markdown',
  __deletedDocumentPreview: true,
  __changeAddedLines: null,
  __changeDeletedLines: null,
  __changeBinary: false,
} satisfies Omit<DeletedDocumentEntry, 'path' | 'filename' | 'title' | '__deletedRelativePath'>

function appTauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

function createPulseDeletedDocumentEntry(fullPath: string, relativePath: string): DeletedDocumentEntry {
  const filename = relativePath.split('/').pop() ?? relativePath
  return {
    ...DELETED_DOCUMENT_PREVIEW_DEFAULTS,
    path: fullPath,
    filename,
    title: filenameStemToTitle(filename),
    __deletedRelativePath: relativePath,
  }
}

function useQueuedDiffRequest(): QueuedDiffRequest {
  const pendingDiffRequestIdRef = useRef(0)
  const [pendingDiffRequest, setPendingDiffRequest] = useState<CommitDiffRequest | null>(null)

  const queuePendingDiff = useCallback((path: string, commitHash?: string) => {
    pendingDiffRequestIdRef.current += 1
    setPendingDiffRequest({
      requestId: pendingDiffRequestIdRef.current,
      path,
      commitHash,
    })
  }, [])

  const handlePendingDiffHandled = useCallback((requestId: number) => {
    setPendingDiffRequest((current) => (current?.requestId === requestId ? null : current))
  }, [])

  return {
    pendingDiffRequest,
    queuePendingDiff,
    handlePendingDiffHandled,
  }
}

function useDocumentRootPathResolver({
  allGitModifiedFiles,
  resolvedPath,
  tabs,
  documentEntries,
  visibleEntries,
}: Pick<GitFileWorkflowParams, 'allGitModifiedFiles' | 'resolvedPath' | 'tabs' | 'documentEntries' | 'visibleEntries'>) {
  const findEntryForPath = useCallback(
    (path: string) => {
    const openTabEntry = tabs.find((tab) => tab.entry.path === path)?.entry
    if (openTabEntry) return openTabEntry

    const visibleEntry = visibleEntries.find((entry) => entry.path === path)
    if (visibleEntry) return visibleEntry

    return documentEntries.find((entry) => entry.path === path) ?? null
    },
    [tabs, documentEntries, visibleEntries],
  )

  return useCallback(
    (path: string) => {
    const entry = findEntryForPath(path)
    if (entry) return documentRootPathForEntry(entry, resolvedPath)

      const modifiedFile = allGitModifiedFiles.find(
        (file) => file.path === path || file.relativePath === path || path.endsWith(`/${file.relativePath}`),
    )
    return modifiedFile?.documentRootPath ?? resolvedPath
    },
    [allGitModifiedFiles, findEntryForPath, resolvedPath],
  )
}

function useGitDiffLoaders(documentRootPathForFilePath: (path: string) => string) {
  const loadGitHistoryForPath = useCallback(
    async (path: string): Promise<GitCommit[]> => {
    try {
      return await appTauriCall<GitCommit[]>('get_file_history', {
        documentRootPath: documentRootPathForFilePath(path),
        filePath: path,
      })
    } catch (err) {
      console.warn('Failed to load git history:', err)
      return []
    }
    },
    [documentRootPathForFilePath],
  )

  const loadDiffForPath = useCallback(
    (path: string): Promise<string> =>
    appTauriCall<string>('get_file_diff', {
      documentRootPath: documentRootPathForFilePath(path),
      filePath: path,
      }),
    [documentRootPathForFilePath],
  )

  const loadDiffAtCommitForPath = useCallback(
    (path: string, commitHash: string): Promise<string> =>
    appTauriCall<string>('get_file_diff_at_commit', {
      documentRootPath: documentRootPathForFilePath(path),
      filePath: path,
      commitHash,
      }),
    [documentRootPathForFilePath],
  )

  return {
    loadGitHistoryForPath,
    loadDiffForPath,
    loadDiffAtCommitForPath,
  }
}

function usePulseDocumentOpen({
  entriesByPath,
  historyRepositoryPath,
  onOpenTabWithContent,
  onSelectDocument,
  queuePendingDiff,
}: Pick<GitFileWorkflowParams, 'entriesByPath' | 'historyRepositoryPath' | 'onOpenTabWithContent' | 'onSelectDocument'> & {
  queuePendingDiff: (path: string, commitHash?: string) => void
}) {
  return useCallback(
    (relativePath: string, commitHash?: string) => {
    const fullPath = `${historyRepositoryPath}/${relativePath}`
    const entry = entriesByPath.get(fullPath) ?? entriesByPath.get(relativePath)

    if (commitHash) {
      const targetPath = entry?.path ?? fullPath
      queuePendingDiff(targetPath, commitHash)
      if (entry) {
        void onSelectDocument(entry)
      } else {
        onOpenTabWithContent(createPulseDeletedDocumentEntry(fullPath, relativePath), 'Content not available')
      }
      return
    }

    if (entry) {
      void onSelectDocument(entry)
    }
    },
    [entriesByPath, historyRepositoryPath, onOpenTabWithContent, onSelectDocument, queuePendingDiff],
  )
}

function isDiscardedFileActive(activePath: string | null, targetFile: ModifiedFile | undefined, relativePath: string) {
  return !!activePath && (activePath === targetFile?.path || activePath.endsWith(`/${relativePath}`))
}

function findReloadedDiscardTarget(entries: FileEntry[], targetFile: ModifiedFile | undefined, relativePath: string) {
  return entries.find((entry) => entry.path === targetFile?.path || entry.path.endsWith(`/${relativePath}`))
}

async function syncActiveTabAfterDiscard({
  activePathBefore,
  onCloseAllTabs,
  onReplaceActiveTab,
  reloadedEntries,
  relativePath,
  targetFile,
}: {
  activePathBefore: string | null
  onCloseAllTabs: () => void
  onReplaceActiveTab: (entry: FileEntry) => Promise<unknown> | unknown
  reloadedEntries: FileEntry[]
  relativePath: string
  targetFile: ModifiedFile | undefined
}) {
  if (!isDiscardedFileActive(activePathBefore, targetFile, relativePath)) return

  const refreshedEntry = findReloadedDiscardTarget(reloadedEntries, targetFile, relativePath)
  if (refreshedEntry) {
    await onReplaceActiveTab(refreshedEntry)
  } else {
    onCloseAllTabs()
  }
}

function useDiscardFileAction(
  options: Pick<
    GitFileWorkflowParams,
    | 'activeTabPath'
    | 'changesRepositoryPath'
    | 'loadModifiedFilesForRepository'
    | 'onCloseAllTabs'
    | 'onReplaceActiveTab'
    | 'reloadDocumentRoot'
    | 'selectedChangesModifiedFiles'
    | 'setToastMessage'
  >,
) {
  const {
    activeTabPath,
    changesRepositoryPath,
    loadModifiedFilesForRepository,
    onCloseAllTabs,
    onReplaceActiveTab,
    reloadDocumentRoot,
    selectedChangesModifiedFiles,
    setToastMessage,
  } = options
  return useCallback(
    async (relativePath: string) => {
    const targetFile = selectedChangesModifiedFiles.find((file) => file.relativePath === relativePath)
    try {
        await appTauriCall('git_discard_file', {
          documentRootPath: changesRepositoryPath,
          relativePath,
        })
        await loadModifiedFilesForRepository(changesRepositoryPath, {
          includeStats: true,
        })
      await syncActiveTabAfterDiscard({
        activePathBefore: activeTabPath,
        onCloseAllTabs,
        onReplaceActiveTab,
        reloadedEntries: await reloadDocumentRoot(),
        relativePath,
        targetFile,
      })
    } catch (err) {
      setToastMessage(typeof err === 'string' ? err : 'Failed to discard changes')
    }
    },
    [
    activeTabPath,
    changesRepositoryPath,
    loadModifiedFilesForRepository,
    onCloseAllTabs,
    onReplaceActiveTab,
    reloadDocumentRoot,
    selectedChangesModifiedFiles,
    setToastMessage,
    ],
  )
}

function useOpenDeletedDocumentAction({
  loadDiffForPath,
  onOpenTabWithContent,
  queuePendingDiff,
  setToastMessage,
}: Pick<GitFileWorkflowParams, 'onOpenTabWithContent' | 'setToastMessage'> & {
  loadDiffForPath: (path: string) => Promise<string>
  queuePendingDiff: (path: string, commitHash?: string) => void
}) {
  return useCallback(
    async (entry: DeletedDocumentEntry) => {
    let previewContent = 'Content not available (untracked)'
    let hasDiff = false
    try {
      const diff = await loadDiffForPath(entry.path)
      hasDiff = diff.length > 0
      previewContent = extractDeletedContentFromDiff(diff) ?? previewContent
    } catch (err) {
      console.warn('Failed to load deleted file preview:', err)
    }
    onOpenTabWithContent(entry, previewContent)
    if (hasDiff) {
      queuePendingDiff(entry.path)
    } else {
      setToastMessage('Content not available (untracked)')
    }
    },
    [loadDiffForPath, onOpenTabWithContent, queuePendingDiff, setToastMessage],
  )
}

function useDeletedDocumentWorkflow(
  options: Pick<
    GitFileWorkflowParams,
    | 'activeTabPath'
    | 'changesRepositoryPath'
    | 'loadModifiedFilesForRepository'
    | 'onCloseAllTabs'
    | 'onOpenTabWithContent'
    | 'onReplaceActiveTab'
    | 'reloadDocumentRoot'
    | 'selectedChangesModifiedFiles'
    | 'setToastMessage'
  > & {
    loadDiffForPath: (path: string) => Promise<string>
    queuePendingDiff: (path: string, commitHash?: string) => void
  },
) {
  const {
    activeTabPath,
    changesRepositoryPath,
    loadDiffForPath,
    loadModifiedFilesForRepository,
    onCloseAllTabs,
    onOpenTabWithContent,
    onReplaceActiveTab,
    queuePendingDiff,
    reloadDocumentRoot,
    selectedChangesModifiedFiles,
    setToastMessage,
  } = options
  const handleDiscardFile = useDiscardFileAction({
    activeTabPath,
    changesRepositoryPath,
    loadModifiedFilesForRepository,
    onCloseAllTabs,
    onReplaceActiveTab,
    reloadDocumentRoot,
    selectedChangesModifiedFiles,
    setToastMessage,
  })
  const handleOpenDeletedDocument = useOpenDeletedDocumentAction({
    loadDiffForPath,
    onOpenTabWithContent,
    queuePendingDiff,
    setToastMessage,
  })

  return {
    handleDiscardFile,
    handleOpenDeletedDocument,
  }
}

function useReplaceActiveTabWithQueuedDiff({
  effectiveSelection,
  onReplaceActiveTab,
  queuePendingDiff,
}: Pick<GitFileWorkflowParams, 'effectiveSelection' | 'onReplaceActiveTab'> & {
  queuePendingDiff: (path: string, commitHash?: string) => void
}) {
  return useCallback(
    (entry: FileEntry) => {
    onReplaceActiveTab(entry)
    if (effectiveSelection.kind === 'filter' && effectiveSelection.filter === 'changes') {
      queuePendingDiff(entry.path)
    }
    },
    [effectiveSelection, onReplaceActiveTab, queuePendingDiff],
  )
}

function useActiveDeletedFile(activeTabPath: string | null, allGitModifiedFiles: ModifiedFile[]) {
  return useMemo(() => {
    if (!activeTabPath) return null
    return (
      allGitModifiedFiles.find(
        (file) =>
          file.status === 'deleted' && (file.path === activeTabPath || activeTabPath.endsWith(`/${file.relativePath}`)),
    ) ?? null
    )
  }, [activeTabPath, allGitModifiedFiles])
}

function useActiveDocumentModified(activeTabPath: string | null, allGitModifiedFiles: ModifiedFile[]) {
  return useMemo(
    () => allGitModifiedFiles.some((file) => file.path === activeTabPath),
    [activeTabPath, allGitModifiedFiles],
  )
}

function useDeletedWorkflowForParams(
  params: GitFileWorkflowParams,
  loadDiffForPath: (path: string) => Promise<string>,
  queuePendingDiff: (path: string, commitHash?: string) => void,
) {
  return useDeletedDocumentWorkflow({
    activeTabPath: params.activeTabPath,
    changesRepositoryPath: params.changesRepositoryPath,
    loadDiffForPath,
    loadModifiedFilesForRepository: params.loadModifiedFilesForRepository,
    onCloseAllTabs: params.onCloseAllTabs,
    onOpenTabWithContent: params.onOpenTabWithContent,
    onReplaceActiveTab: params.onReplaceActiveTab,
    queuePendingDiff,
    reloadDocumentRoot: params.reloadDocumentRoot,
    selectedChangesModifiedFiles: params.selectedChangesModifiedFiles,
    setToastMessage: params.setToastMessage,
  })
}

export function useGitFileWorkflows(params: GitFileWorkflowParams) {
  const { pendingDiffRequest, queuePendingDiff, handlePendingDiffHandled } = useQueuedDiffRequest()
  const documentRootPathForFilePath = useDocumentRootPathResolver(params)
  const { loadGitHistoryForPath, loadDiffForPath, loadDiffAtCommitForPath } = useGitDiffLoaders(documentRootPathForFilePath)
  const handlePulseOpenDocument = usePulseDocumentOpen({
    entriesByPath: params.entriesByPath,
    historyRepositoryPath: params.historyRepositoryPath,
    onOpenTabWithContent: params.onOpenTabWithContent,
    onSelectDocument: params.onSelectDocument,
    queuePendingDiff,
  })
  const { handleDiscardFile, handleOpenDeletedDocument } = useDeletedWorkflowForParams(
    params,
    loadDiffForPath,
    queuePendingDiff,
  )
  const handleReplaceActiveTabWithQueuedDiff = useReplaceActiveTabWithQueuedDiff({
    effectiveSelection: params.effectiveSelection,
    onReplaceActiveTab: params.onReplaceActiveTab,
    queuePendingDiff,
  })
  const activeDeletedFile = useActiveDeletedFile(params.activeTabPath, params.allGitModifiedFiles)
  const activeDocumentModified = useActiveDocumentModified(params.activeTabPath, params.allGitModifiedFiles)

  return {
    activeDeletedFile,
    activeDocumentModified,
    handleDiscardFile,
    handleOpenDeletedDocument,
    handlePendingDiffHandled,
    handlePulseOpenDocument,
    handleReplaceActiveTabWithQueuedDiff,
    loadDiffAtCommitForPath,
    loadDiffForPath,
    loadGitHistoryForPath,
    pendingDiffRequest,
  }
}
