import { useCallback, useEffect } from 'react'
import type { FileEntry, DocumentNavigationSelection } from '../../types'
import type { ImmediateCreateOptions } from '../../hooks/useDocumentCreation'

import { isDeletedDocumentEntry, routeDocumentClick } from './documentListUtils'
import type { DeletedDocumentEntry } from './documentListUtils'
import { useMultiSelect, type MultiSelectState } from '../../hooks/useMultiSelect'
import { useDocumentListKeyboard } from '../../hooks/useDocumentListKeyboard'
import { prefetchDocumentContent } from '../../hooks/useTabManagement'

// --- useModifiedFilesState ---

function canPrefetchEntryContent(entry: FileEntry): boolean {
  return !isDeletedDocumentEntry(entry) && entry.fileKind !== 'binary'
}

interface UseDocumentListInteractionsParams {
  searched: FileEntry[]
  selectedDocumentPath: string | null
  selection: DocumentNavigationSelection
  isChangesView: boolean
  searchVisible: boolean
  toggleSearch: () => void
  onReplaceActiveTab: (entry: FileEntry) => void
  onOpenDeletedDocument?: (entry: DeletedDocumentEntry) => void
  onOpenInNewWindow?: (entry: FileEntry) => void
  onAutoTriggerDiff?: () => void
  onDiscardFile?: (relativePath: string) => Promise<void>
  openContextMenuForEntry: (entry: FileEntry, point: { x: number; y: number }) => void
  onCreateDocument: (options?: ImmediateCreateOptions) => void
}

function createDocumentRequestForSelection(selection: DocumentNavigationSelection): ImmediateCreateOptions {
  return selection.kind === 'folder'
    ? { creationPath: 'folder_header', folderPath: selection.path, documentRootPath: selection.rootPath }
    : { creationPath: 'document_list' }
}

function createDocumentForSelection(
  onCreateDocument: (options?: ImmediateCreateOptions) => void,
  selection: DocumentNavigationSelection,
): void {
  onCreateDocument(createDocumentRequestForSelection(selection))
}

function resolveChangesContextMenuEntry(
  event: React.KeyboardEvent<HTMLDivElement>,
  isChangesView: boolean,
  onDiscardFile: ((relativePath: string) => Promise<void>) | undefined,
  highlightedPath: string | null,
  searched: FileEntry[]
) {
  if (!isChangesView || !onDiscardFile || !event.shiftKey || event.key !== 'F10' || !highlightedPath) return null
  return searched.find((candidate) => candidate.path === highlightedPath) ?? null
}

function openHighlightedChangesContextMenu(
  entry: FileEntry,
  openContextMenuForEntry: (entry: FileEntry, point: { x: number; y: number }) => void
) {
  const row = document.querySelector<HTMLElement>(`[data-document-path="${entry.path}"]`)
  const rect = row?.getBoundingClientRect()
  openContextMenuForEntry(entry, {
    x: rect ? rect.left + 24 : 160,
    y: rect ? rect.bottom - 8 : 160,
  })
}

function useKeyboardInteractionState(
  options: Pick<
    UseDocumentListInteractionsParams,
    | 'searched'
    | 'selectedDocumentPath'
    | 'searchVisible'
    | 'toggleSearch'
    | 'onReplaceActiveTab'
    | 'onOpenDeletedDocument'
  >
) {
  const { searched, selectedDocumentPath, searchVisible, toggleSearch, onReplaceActiveTab, onOpenDeletedDocument } =
    options
  const keyboardEntries = searched

  const handleKeyboardOpen = useCallback(
    (entry: FileEntry) => {
      if (isDeletedDocumentEntry(entry)) {
        onOpenDeletedDocument?.(entry)
        return
      }
      onReplaceActiveTab(entry)
    },
    [onOpenDeletedDocument, onReplaceActiveTab]
  )

  const handleKeyboardPrefetch = useCallback((entry: FileEntry) => {
    if (canPrefetchEntryContent(entry)) prefetchDocumentContent(entry)
  }, [])

  const handleModifiedOpen = useCallback(
    async (entry: FileEntry) => {
      if (isDeletedDocumentEntry(entry)) return
      await onReplaceActiveTab(entry)
    },
    [onReplaceActiveTab]
  )

  const documentListKeyboard = useDocumentListKeyboard({
    items: keyboardEntries,
    selectedDocumentPath,
    onOpen: handleKeyboardOpen,
    onModifiedOpen: handleModifiedOpen,
    onPrefetch: handleKeyboardPrefetch,
    searchVisible,
    toggleSearch,
    enabled: true,
  })
  const multiSelect = useMultiSelect(keyboardEntries, selectedDocumentPath)

  return { handleModifiedOpen, multiSelect, documentListKeyboard }
}

function useDocumentClickHandler({
  isChangesView,
  onReplaceActiveTab,
  handleModifiedOpen,
  onOpenDeletedDocument,
  onOpenInNewWindow,
  onAutoTriggerDiff,
  multiSelect,
}: {
  isChangesView: boolean
  onReplaceActiveTab: (entry: FileEntry) => void
  handleModifiedOpen: (entry: FileEntry) => Promise<void>
  onOpenDeletedDocument?: (entry: DeletedDocumentEntry) => void
  onOpenInNewWindow?: (entry: FileEntry) => void
  onAutoTriggerDiff?: () => void
  multiSelect: MultiSelectState
}) {
  return useCallback(
    (entry: FileEntry, event: React.MouseEvent) => {
      if (isDeletedDocumentEntry(entry)) {
        routeDocumentClick(entry, event, {
          onReplace: () => onOpenDeletedDocument?.(entry),
          onModifiedOpen: () => onOpenDeletedDocument?.(entry),
          multiSelect,
        })
        return
      }

      routeDocumentClick(entry, event, {
        onReplace: onReplaceActiveTab,
        onModifiedOpen: handleModifiedOpen,
        onOpenInNewWindow,
        multiSelect,
      })

      if (isChangesView && onAutoTriggerDiff) {
        setTimeout(onAutoTriggerDiff, 50)
      }
    },
    [
      isChangesView,
      multiSelect,
      onAutoTriggerDiff,
      onOpenDeletedDocument,
      onOpenInNewWindow,
      onReplaceActiveTab,
      handleModifiedOpen,
    ]
  )
}

function useListKeyDownHandler({
  isChangesView,
  onDiscardFile,
  highlightedPath,
  searched,
  openContextMenuForEntry,
  handleKeyDown,
}: {
  isChangesView: boolean
  onDiscardFile?: (relativePath: string) => Promise<void>
  highlightedPath: string | null
  searched: FileEntry[]
  openContextMenuForEntry: (entry: FileEntry, point: { x: number; y: number }) => void
  handleKeyDown: (event: React.KeyboardEvent) => void
}) {
  return useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const entry = resolveChangesContextMenuEntry(event, isChangesView, onDiscardFile, highlightedPath, searched)
      if (entry) {
        event.preventDefault()
        event.stopPropagation()
        openHighlightedChangesContextMenu(entry, openContextMenuForEntry)
        return
      }

      handleKeyDown(event)
    },
    [handleKeyDown, highlightedPath, isChangesView, onDiscardFile, openContextMenuForEntry, searched]
  )
}

function useResetDocumentMultiSelection(selection: DocumentNavigationSelection, clearSelection: () => void) {
  useEffect(() => {
    clearSelection()
  }, [clearSelection, selection])
}

export function useDocumentListInteractions(options: UseDocumentListInteractionsParams) {
  const { selection, onCreateDocument } = options
  const { handleModifiedOpen, multiSelect, documentListKeyboard } = useKeyboardInteractionState(options)
  useResetDocumentMultiSelection(selection, multiSelect.clear)
  const handleClickDocument = useDocumentClickHandler({ ...options, handleModifiedOpen, multiSelect })
  const handleListKeyDown = useListKeyDownHandler({
    ...options,
    highlightedPath: documentListKeyboard.highlightedPath,
    handleKeyDown: documentListKeyboard.handleKeyDown,
  })
  const handleCreateDocument = useCallback(() => {
    createDocumentForSelection(onCreateDocument, selection)
  }, [onCreateDocument, selection])
  return { handleClickDocument, handleCreateDocument, handleListKeyDown, multiSelect, documentListKeyboard }
}
