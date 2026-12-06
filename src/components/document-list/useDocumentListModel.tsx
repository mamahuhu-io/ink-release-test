import { useEffect, useCallback } from 'react'
import type { FileEntry, DocumentNavigationSelection, ModifiedFile, DocumentStatus } from '../../types'
import type { AppLocale } from '../../lib/i18n'
import type { AllDocumentsFileVisibility } from '../../utils/allDocumentsFileVisibility'
import type { GitRepositoryOption } from '../../utils/gitRepositories'
import type { ImmediateCreateOptions } from '../../hooks/useDocumentCreation'
import { DocumentItem } from '../DocumentItem'
import { prefetchDocumentContent } from '../../hooks/useTabManagement'
import type { MultiSelectState } from '../../hooks/useMultiSelect'
import { isDeletedDocumentEntry, resolveHeaderTitle, type DeletedDocumentEntry } from './documentListUtils'
import { useChangeStatusResolver, useModifiedFilesState, useDocumentListInteractions } from './documentListHooks'
import { useChangesContextMenu } from './DocumentListChangesMenu'
import { useDocumentListContextMenu } from './DocumentListContextMenu'
import {
  addDocumentListSearchToggleListener,
  dispatchDocumentListSearchAvailability,
} from '../../utils/documentListSearchEvents'
import { useBulkActions, useDocumentListContent } from './useDocumentListContent'

interface UseDocumentListInteractionStateParams {
  searched: FileEntry[]
  selectedDocumentPath: string | null
  selection: DocumentNavigationSelection
  isChangesView: boolean
  searchVisible: boolean
  toggleSearch: () => void
  modifiedFiles?: ModifiedFile[]
  onReplaceActiveTab: (entry: FileEntry) => void
  onOpenDeletedDocument?: (entry: DeletedDocumentEntry) => void
  onOpenInNewWindow?: (entry: FileEntry) => void
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  onExportPdf?: (entry: FileEntry) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  canCopyGitUrl?: (entry: FileEntry) => boolean
  onCopyGitUrl?: (entry: FileEntry) => void
  onAutoTriggerDiff?: () => void
  onDiscardFile?: (relativePath: string) => Promise<void>
  onCreateDocument: (options?: ImmediateCreateOptions) => void
  onBulkDeletePermanently?: (paths: string[]) => void
  locale: AppLocale
}

function useDocumentListInteractionState(options: UseDocumentListInteractionStateParams) {
  const changesContextMenu = useChangesContextMenu({
    isChangesView: options.isChangesView,
    onDiscardFile: options.onDiscardFile,
    modifiedFiles: options.modifiedFiles,
    locale: options.locale,
  })
  const documentListContextMenu = useDocumentListContextMenu({
    locale: options.locale,
    onOpenInNewWindow: options.onOpenInNewWindow,
    onRenameFilename: options.onRenameFilename,
    onExportPdf: options.onExportPdf,
    onDeletePaths: options.onBulkDeletePermanently,
    onRevealFile: options.onRevealFile,
    onCopyFilePath: options.onCopyFilePath,
    canCopyGitUrl: options.canCopyGitUrl,
    onCopyGitUrl: options.onCopyGitUrl,
  })
  const handlers = useDocumentListInteractions({
    ...options,
    openContextMenuForEntry: changesContextMenu.openContextMenuForEntry,
  })
  const getChangeStatus = useChangeStatusResolver(options.isChangesView, options.modifiedFiles)
  const { handleBulkDeletePermanently } = useBulkActions(handlers.multiSelect, options.onBulkDeletePermanently)
  return { ...handlers, changesContextMenu, documentListContextMenu, getChangeStatus, handleBulkDeletePermanently }
}

interface UseRenderItemParams {
  entries: FileEntry[]
  selectedDocumentPath: string | null
  typeEntryMap: Record<string, FileEntry>
  displayPropsOverride?: string[] | null
  isChangesView: boolean
  onDiscardFile?: (relativePath: string) => Promise<void>
  resolvedGetDocumentStatus: (path: string) => DocumentStatus
  getChangeStatus: (path: string) => ModifiedFile['status'] | undefined
  handleClickDocument: (entry: FileEntry, event: React.MouseEvent) => void
  changesContextMenu?: ((entry: FileEntry, event: React.MouseEvent) => void) | undefined
  documentListContextMenu?: ((entry: FileEntry, event: React.MouseEvent) => void) | undefined
  multiSelect: MultiSelectState
  documentListKeyboard: { highlightedPath: string | null }
}

function useRenderItem(options: UseRenderItemParams) {
  const {
    entries,
    selectedDocumentPath,
    typeEntryMap,
    displayPropsOverride,
    isChangesView,
    onDiscardFile,
    resolvedGetDocumentStatus,
    getChangeStatus,
    handleClickDocument,
    changesContextMenu,
    documentListContextMenu,
    multiSelect,
    documentListKeyboard,
  } = options
  const contextMenuHandler = isChangesView && onDiscardFile ? changesContextMenu : documentListContextMenu
  return useCallback(
    (entry: FileEntry) => (
      <DocumentItem
        key={entry.path}
        entry={entry}
        isSelected={selectedDocumentPath === entry.path}
        isMultiSelected={multiSelect.selectedPaths.has(entry.path)}
        isHighlighted={entry.path === documentListKeyboard.highlightedPath}
        documentStatus={resolvedGetDocumentStatus(entry.path)}
        changeStatus={getChangeStatus(entry.path)}
        typeEntryMap={typeEntryMap}
        allEntries={entries}
        displayPropsOverride={displayPropsOverride}
        onClickDocument={handleClickDocument}
        onPrefetch={isDeletedDocumentEntry(entry) ? undefined : prefetchDocumentContent}
        onContextMenu={contextMenuHandler}
      />
    ),
    [
      contextMenuHandler,
      displayPropsOverride,
      entries,
      getChangeStatus,
      handleClickDocument,
      multiSelect.selectedPaths,
      documentListKeyboard.highlightedPath,
      resolvedGetDocumentStatus,
      selectedDocumentPath,
      typeEntryMap,
    ]
  )
}

export interface DocumentListProps {
  entries: FileEntry[]
  selection: DocumentNavigationSelection
  selectedDocument: FileEntry | null
  loading?: boolean
  modifiedFiles?: ModifiedFile[]
  modifiedFilesError?: string | null
  gitRepositories?: GitRepositoryOption[]
  selectedGitRepositoryPath?: string
  onGitRepositoryChange?: (path: string) => void
  getDocumentStatus?: (path: string) => DocumentStatus
  sidebarCollapsed?: boolean
  onSelectDocument: (entry: FileEntry) => void
  onReplaceActiveTab: (entry: FileEntry) => void
  onCreateDocument: (options?: ImmediateCreateOptions) => void
  onBulkDeletePermanently?: (paths: string[]) => void
  onOpenInNewWindow?: (entry: FileEntry) => void
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  onExportPdf?: (entry: FileEntry) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  canCopyGitUrl?: (entry: FileEntry) => boolean
  onCopyGitUrl?: (entry: FileEntry) => void
  onDiscardFile?: (relativePath: string) => Promise<void>
  onAutoTriggerDiff?: () => void
  onOpenDeletedDocument?: (entry: DeletedDocumentEntry) => void
  allDocumentsDocumentListProperties?: string[] | null
  onUpdateAllDocumentsDocumentListProperties?: (value: string[] | null) => void
  visibleDocumentsRef?: React.MutableRefObject<FileEntry[]>
  allDocumentsFileVisibility?: AllDocumentsFileVisibility
  locale?: AppLocale
}

type ListContent = ReturnType<typeof useDocumentListContent>
type ListInteraction = ReturnType<typeof useDocumentListInteractionState>
type ListKeyboard = ListInteraction['documentListKeyboard']

function useDocumentListSearchBindings(content: ListContent, keyboard: ListKeyboard) {
  const { isPanelActive, toggleSearchShortcut, focusList } = keyboard
  useEffect(() => {
    dispatchDocumentListSearchAvailability(isPanelActive)
    return () => dispatchDocumentListSearchAvailability(false)
  }, [isPanelActive])
  useEffect(
    () =>
      addDocumentListSearchToggleListener(() => {
        if (isPanelActive) toggleSearchShortcut()
      }),
    [isPanelActive, toggleSearchShortcut]
  )
  const closeSearch = content.closeSearch
  return useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeSearch()
      requestAnimationFrame(() => focusList())
    },
    [closeSearch, focusList]
  )
}

function listKeyboardBindings(keyboard: ListKeyboard) {
  return {
    documentListPanelRef: keyboard.panelRef,
    handleDocumentListPanelBlurCapture: keyboard.handlePanelBlurCapture,
    handleDocumentListPanelFocusCapture: keyboard.handlePanelFocusCapture,
    documentListContainerRef: keyboard.containerRef,
    handleDocumentListBlur: keyboard.handleBlur,
    handleDocumentListFocus: keyboard.handleFocus,
    focusDocumentList: keyboard.focusList,
    documentListVirtuosoRef: keyboard.virtuosoRef,
  }
}

function listContentBindings(content: ListContent) {
  return {
    listSort: content.listSort,
    listDirection: content.listDirection,
    customProperties: content.customProperties,
    isSearching: content.isSearching,
    searchVisible: content.searchVisible,
    search: content.search,
    searchInputRef: content.searchInputRef,
    propertyPicker: content.propertyPicker,
    handleSortChange: content.handleSortChange,
    toggleSearch: content.toggleSearch,
    setSearch: content.setSearch,
    searched: content.searched,
    query: content.query,
  }
}

function listPresentationDefaults(options: DocumentListProps) {
  return {
    sidebarCollapsed: options.sidebarCollapsed ?? false,
    loading: options.loading ?? false,
    locale: options.locale ?? 'en',
  }
}

function listGitContext(options: DocumentListProps) {
  return {
    isChangesView: options.selection.kind === 'filter' && options.selection.filter === 'changes',
    gitRepositories: options.gitRepositories ?? [],
    selectedGitRepositoryPath: options.selectedGitRepositoryPath ?? '',
    onGitRepositoryChange: options.onGitRepositoryChange,
    modifiedFilesError: options.modifiedFilesError,
  }
}

function listLayoutState(options: DocumentListProps, interaction: ListInteraction) {
  return {
    title: resolveHeaderTitle(options.selection, options.locale),
    ...listPresentationDefaults(options),
    ...listGitContext(options),
    handleCreateDocument: interaction.handleCreateDocument,
    handleListKeyDown: interaction.handleListKeyDown,
    multiSelect: interaction.multiSelect,
    handleBulkDeletePermanently: interaction.handleBulkDeletePermanently,
    contextMenuNode: (
      <>
        {interaction.changesContextMenu.contextMenuNode}
        {interaction.documentListContextMenu.contextMenuNode}
      </>
    ),
    dialogNode: interaction.changesContextMenu.dialogNode,
  }
}

export function useDocumentListModel(options: DocumentListProps) {
  const selectedDocumentPath = options.selectedDocument?.path ?? null
  const modified = useModifiedFilesState(options.modifiedFiles, options.getDocumentStatus)
  const content = useDocumentListContent({ ...options, ...modified, selectedDocumentPath })
  const isChangesView = options.selection.kind === 'filter' && options.selection.filter === 'changes'
  const interaction = useDocumentListInteractionState({
    ...options,
    selectedDocumentPath,
    searched: content.searched,
    isChangesView,
    searchVisible: content.searchVisible,
    toggleSearch: content.toggleSearch,
    locale: options.locale ?? 'en',
  })
  const renderItem = useRenderItem({
    ...options,
    selectedDocumentPath,
    typeEntryMap: content.typeEntryMap,
    displayPropsOverride: content.displayPropsOverride,
    isChangesView,
    resolvedGetDocumentStatus: modified.resolvedGetDocumentStatus,
    getChangeStatus: interaction.getChangeStatus,
    handleClickDocument: interaction.handleClickDocument,
    changesContextMenu: interaction.changesContextMenu.handleDocumentContextMenu,
    documentListContextMenu: interaction.documentListContextMenu.handleDocumentContextMenu,
    multiSelect: interaction.multiSelect,
    documentListKeyboard: interaction.documentListKeyboard,
  })
  const handleSearchKeyDown = useDocumentListSearchBindings(content, interaction.documentListKeyboard)
  return {
    ...listContentBindings(content),
    ...listKeyboardBindings(interaction.documentListKeyboard),
    ...listLayoutState(options, interaction),
    renderItem,
    handleSearchKeyDown,
  }
}
