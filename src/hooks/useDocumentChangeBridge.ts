import { useCallback } from 'react'
import type { FileEntry } from '../types'
import { refreshDocumentChanges } from '../utils/documentChangeRefresh'

interface DocumentChangeBridgeDeps {
  entriesByPath: Map<string, FileEntry>
  documentRootPath: string
  reloadFileIndex: () => Promise<FileEntry[]>
  reloadFolders: () => Promise<unknown> | unknown
  removeActiveDocument: () => void
  replaceActiveTab: (entry: FileEntry) => Promise<void>
  refocusActiveEditor?: (path: string) => void
  hasUnsavedChanges: (path: string) => boolean
  shouldRefocusActiveEditor?: () => boolean
  onSelectDocument: (entry: FileEntry) => void
  activeTabPath: string | null
  getActiveTabPath?: () => string | null
}

type RefreshAgentChangesOptions = Pick<
  DocumentChangeBridgeDeps,
  | 'activeTabPath'
  | 'removeActiveDocument'
  | 'getActiveTabPath'
  | 'hasUnsavedChanges'
  | 'refocusActiveEditor'
  | 'reloadFolders'
  | 'reloadFileIndex'
  | 'replaceActiveTab'
  | 'documentRootPath'
  | 'shouldRefocusActiveEditor'
> & { updatedFiles: string[] }
type RefreshAgentChangesDeps = Omit<RefreshAgentChangesOptions, 'updatedFiles'>

function findEntry(entriesByPath: Map<string, FileEntry>, documentRootPath: string, path: string): FileEntry | undefined {
  return entriesByPath.get(path) ?? entriesByPath.get(`${documentRootPath}/${path}`)
}

function findInFresh(entries: FileEntry[], documentRootPath: string, path: string): FileEntry | undefined {
  return entries.find((e) => e.path === path || e.path === `${documentRootPath}/${path}`)
}

function refreshAgentChangedFiles(options: RefreshAgentChangesOptions) {
  const { documentRootPath, updatedFiles, ...refreshOptions } = options
  return refreshDocumentChanges({
    ...refreshOptions,
    updatedFiles,
    documentRootPath: documentRootPath,
  })
}

function useRefreshAgentChanges(options: RefreshAgentChangesDeps) {
  const { activeTabPath, removeActiveDocument, getActiveTabPath, hasUnsavedChanges, refocusActiveEditor, reloadFolders, reloadFileIndex, replaceActiveTab, documentRootPath, shouldRefocusActiveEditor } = options
  return useCallback(
    (updatedFiles: string[]) =>
    refreshAgentChangedFiles({
      activeTabPath,
      removeActiveDocument,
      getActiveTabPath,
      hasUnsavedChanges,
      reloadFolders,
      reloadFileIndex,
      replaceActiveTab,
      refocusActiveEditor,
      shouldRefocusActiveEditor,
      updatedFiles,
      documentRootPath,
      }),
    [
    activeTabPath,
    removeActiveDocument,
    getActiveTabPath,
    hasUnsavedChanges,
    reloadFolders,
    reloadFileIndex,
    replaceActiveTab,
    refocusActiveEditor,
    documentRootPath,
    shouldRefocusActiveEditor,
    ],
  )
}

export function useDocumentChangeBridge(options: DocumentChangeBridgeDeps) {
  const { entriesByPath, documentRootPath, reloadFileIndex, reloadFolders, removeActiveDocument, replaceActiveTab, refocusActiveEditor, hasUnsavedChanges, shouldRefocusActiveEditor, onSelectDocument, activeTabPath, getActiveTabPath } = options
  const reloadAndOpen = useCallback(
    (path: string) => {
      reloadFileIndex().then((fresh) => {
      const entry = findInFresh(fresh, documentRootPath, path)
      if (entry) onSelectDocument(entry)
    })
    },
    [reloadFileIndex, onSelectDocument, documentRootPath],
  )

  const refreshAgentChanges = useRefreshAgentChanges({
    activeTabPath,
    removeActiveDocument,
    getActiveTabPath,
    hasUnsavedChanges,
    reloadFolders,
    reloadFileIndex,
    replaceActiveTab,
    refocusActiveEditor,
    documentRootPath,
    shouldRefocusActiveEditor,
  })

  const openDocumentByPath = useCallback(
    (path: string) => {
    const entry = findEntry(entriesByPath, documentRootPath, path)
    if (entry) onSelectDocument(entry)
    else reloadAndOpen(path)
    },
    [entriesByPath, documentRootPath, onSelectDocument, reloadAndOpen],
  )

  const handlePulseOpenDocument = useCallback(
    (relativePath: string) => {
      const entry =
        findEntry(entriesByPath, documentRootPath, `${documentRootPath}/${relativePath}`) ?? entriesByPath.get(relativePath)
    if (entry) onSelectDocument(entry)
    },
    [entriesByPath, documentRootPath, onSelectDocument],
  )

  const handleAgentFileModified = useCallback(
    (relativePath: string) => {
    void refreshAgentChanges([relativePath])
    },
    [refreshAgentChanges],
  )

  const handleAgentFilesChanged = useCallback(() => {
    void refreshAgentChanges([])
  }, [refreshAgentChanges])

  return {
    openDocumentByPath,
    handlePulseOpenDocument,
    handleAgentFileCreated: reloadAndOpen,
    handleAgentFileModified,
    handleAgentFilesChanged,
  }
}
