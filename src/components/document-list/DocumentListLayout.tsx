import { translate } from '../../lib/i18n'
import { BulkActionBar } from '../BulkActionBar'
import { DocumentListHeader } from './DocumentListHeader'
import { ListView } from './DocumentListViews'
import type { useDocumentListModel } from './useDocumentListModel'

type DocumentListLayoutProps = ReturnType<typeof useDocumentListModel>

const DOCUMENT_LIST_LOADING_ROWS = [
  { id: 'wide', title: 184, line: 254, selected: false },
  { id: 'selected', title: 142, line: 220, selected: true },
  { id: 'short', title: 98, line: 242, selected: false },
  { id: 'long', title: 212, line: 198, selected: false },
]

function DocumentListLoadingBar({ width }: { width: number }) {
  return <span aria-hidden="true" className="block h-4 rounded bg-muted" style={{ width }} />
}

function DocumentListLoadingRow({ title, line, selected }: { title: number; line: number; selected: boolean }) {
  return (
    <div
      className="border-b border-border"
      style={{
        padding: '12px 12px 10px',
        background: selected ? 'var(--accent-green-light)' : undefined,
      }}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <DocumentListLoadingBar width={title} />
        <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded bg-muted" />
      </div>
      <div className="flex flex-col gap-2">
        <DocumentListLoadingBar width={line} />
        <DocumentListLoadingBar width={Math.round(line * 0.72)} />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <DocumentListLoadingBar width={44} />
        <DocumentListLoadingBar width={82} />
      </div>
    </div>
  )
}

function DocumentListLoadingSkeleton() {
  return (
    <div data-testid="document-list-loading-skeleton" className="animate-pulse">
      {DOCUMENT_LIST_LOADING_ROWS.map((row) => (
        <DocumentListLoadingRow key={row.id} {...row} />
      ))}
    </div>
  )
}

function MultiSelectBar({
  locale,
  multiSelect,
  handleBulkDeletePermanently,
}: Pick<DocumentListLayoutProps, 'locale' | 'multiSelect' | 'handleBulkDeletePermanently'>) {
  if (!multiSelect.isMultiSelecting) return null

  return (
    <BulkActionBar
      locale={locale}
      count={multiSelect.selectedPaths.size}
      onDelete={handleBulkDeletePermanently}
      onClear={multiSelect.clear}
    />
  )
}

function DocumentListContent(
  options: Pick<
    DocumentListLayoutProps,
    | 'loading'
    | 'isChangesView'
    | 'modifiedFilesError'
    | 'searched'
    | 'query'
    | 'renderItem'
    | 'documentListVirtuosoRef'
    | 'locale'
  >
) {
  const { loading, isChangesView, modifiedFilesError, searched, query, renderItem, documentListVirtuosoRef, locale } =
    options
  return (
    <div className="flex-1 overflow-hidden" style={{ minHeight: 0 }}>
      {loading ? (
        <DocumentListLoadingSkeleton />
      ) : (
        <ListView
          isChangesView={isChangesView}
          changesError={modifiedFilesError}
          searched={searched}
          query={query}
          renderItem={renderItem}
          virtuosoRef={documentListVirtuosoRef}
          locale={locale}
        />
      )}
    </div>
  )
}

function DocumentListBody(
  options: Omit<
    DocumentListLayoutProps,
    'documentListPanelRef' | 'handleDocumentListPanelBlurCapture' | 'handleDocumentListPanelFocusCapture'
  >
) {
  const {
    documentListContainerRef,
    locale,
    handleDocumentListBlur,
    handleListKeyDown,
    handleDocumentListFocus,
    focusDocumentList,
  } = options
  return (
    <div
      ref={documentListContainerRef}
      className="relative flex flex-1 flex-col overflow-hidden outline-none"
      style={{ minHeight: 0 }}
      role="listbox"
      aria-label={translate(locale, 'document.files')}
      tabIndex={0}
      onBlur={handleDocumentListBlur}
      onKeyDown={handleListKeyDown}
      onFocus={handleDocumentListFocus}
      onClickCapture={focusDocumentList}
      data-testid="document-list-container"
    >
      <DocumentListContent {...options} />
    </div>
  )
}

function DocumentListLayoutHeader(
  options: Pick<
    DocumentListLayoutProps,
    | 'title'
    | 'isChangesView'
    | 'listSort'
    | 'listDirection'
    | 'customProperties'
    | 'gitRepositories'
    | 'selectedGitRepositoryPath'
    | 'onGitRepositoryChange'
    | 'locale'
    | 'sidebarCollapsed'
    | 'searchVisible'
    | 'search'
    | 'isSearching'
    | 'searchInputRef'
    | 'propertyPicker'
    | 'handleSortChange'
    | 'handleCreateDocument'
    | 'toggleSearch'
    | 'setSearch'
    | 'handleSearchKeyDown'
  >
) {
  const {
    title,
    isChangesView,
    listSort,
    listDirection,
    customProperties,
    gitRepositories,
    selectedGitRepositoryPath,
    onGitRepositoryChange,
    locale,
    sidebarCollapsed,
    searchVisible,
    search,
    isSearching,
    searchInputRef,
    propertyPicker,
    handleSortChange,
    handleCreateDocument,
    toggleSearch,
    setSearch,
    handleSearchKeyDown,
  } = options
  return (
    <DocumentListHeader
      title={title}
      isChangesView={isChangesView}
      listSort={listSort}
      listDirection={listDirection}
      customProperties={customProperties}
      gitRepositories={gitRepositories}
      selectedGitRepositoryPath={selectedGitRepositoryPath}
      onGitRepositoryChange={onGitRepositoryChange}
      locale={locale}
      sidebarCollapsed={sidebarCollapsed}
      searchVisible={searchVisible}
      search={search}
      isSearching={isSearching}
      searchInputRef={searchInputRef}
      propertyPicker={propertyPicker}
      onSortChange={handleSortChange}
      onCreateDocument={handleCreateDocument}
      onToggleSearch={toggleSearch}
      onSearchChange={setSearch}
      onSearchKeyDown={handleSearchKeyDown}
    />
  )
}

function DocumentListFooter(
  options: Pick<
    DocumentListLayoutProps,
    'locale' | 'multiSelect' | 'handleBulkDeletePermanently' | 'contextMenuNode' | 'dialogNode'
  >
) {
  const { locale, multiSelect, handleBulkDeletePermanently, contextMenuNode, dialogNode } = options
  return (
    <>
      <MultiSelectBar
        locale={locale}
        multiSelect={multiSelect}
        handleBulkDeletePermanently={handleBulkDeletePermanently}
      />
      {contextMenuNode}
      {dialogNode}
    </>
  )
}

export function DocumentListLayout({
  documentListPanelRef,
  handleDocumentListPanelBlurCapture,
  handleDocumentListPanelFocusCapture,
  ...contentProps
}: DocumentListLayoutProps) {
  return (
    <div
      ref={documentListPanelRef}
      className="flex flex-col select-none overflow-hidden border-r border-border bg-card text-foreground"
      style={{ height: '100%' }}
      onBlurCapture={handleDocumentListPanelBlurCapture}
      onFocusCapture={handleDocumentListPanelFocusCapture}
    >
      <DocumentListLayoutHeader {...contentProps} />
      <DocumentListBody {...contentProps} />
      <DocumentListFooter {...contentProps} />
    </div>
  )
}
