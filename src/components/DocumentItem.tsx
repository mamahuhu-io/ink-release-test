import type { CSSProperties, DragEventHandler, MouseEvent as ReactMouseEvent, MouseEventHandler, ReactNode } from 'react'
import type { FileEntry, DocumentStatus } from '../types'
import { cn } from '@/lib/utils'
import { getTypeColor, getTypeLightColor } from '../utils/typeColors'
import { filePreviewKind, type FilePreviewKind } from '../utils/filePreview'
import { writeDocumentDragData } from '../utils/documentDragDrop'
import { DocumentItemContent } from './document-item/DocumentItemContent'
const DOCUMENT_ITEM_BASE_CLASS_NAME =
  'relative w-full border-0 border-b border-[var(--border)] bg-transparent p-0 text-left transition-colors'

const BINARY_DOCUMENT_STYLE: CSSProperties = { padding: '14px 16px' }

const DOCUMENT_ITEM_ROW_CLASS_NAMES: Record<DocumentItemRowState, string> = {
  binary: 'cursor-default opacity-50',
  multiSelected: 'cursor-pointer',
  selected: 'cursor-pointer border-l-[3px]',
  highlighted: 'cursor-pointer bg-muted hover:bg-muted',
  default: 'cursor-pointer hover:bg-muted',
}


function resolveDocumentItemRowState({
  isUnavailableBinary,
  isSelected,
  isMultiSelected,
  isHighlighted,
}: DocumentItemVisualState): DocumentItemRowState {
  if (isUnavailableBinary) return 'binary'
  if (isMultiSelected) return 'multiSelected'
  if (isSelected) return 'selected'
  if (isHighlighted) return 'highlighted'
  return 'default'
}


function documentItemClassName(state: DocumentItemVisualState) {
  return cn(DOCUMENT_ITEM_BASE_CLASS_NAME, DOCUMENT_ITEM_ROW_CLASS_NAMES[resolveDocumentItemRowState(state)])
}


function documentItemStyle(
  isSelected: boolean,
  isMultiSelected: boolean,
  typeColor: string,
  typeLightColor: string,
): CSSProperties {
  const base: CSSProperties = {
    padding: isSelected && !isMultiSelected ? '14px 16px 14px 13px' : '14px 16px',
  }
  if (isMultiSelected) base.backgroundColor = 'color-mix(in srgb, var(--accent-blue) 10%, transparent)'
  else if (isSelected) {
    base.borderLeftColor = typeColor
    base.backgroundColor = typeLightColor
  }
  return base
}


function resolveDisplayProps(
  entry: FileEntry,
  typeEntryMap: Record<string, FileEntry>,
  displayPropsOverride?: string[] | null,
): string[] {
  if (displayPropsOverride && displayPropsOverride.length > 0) return displayPropsOverride
  return typeDisplayProps(typeEntryMap[entry.isA ?? ''])
}


function createDocumentItemClickHandler(
  entry: FileEntry,
  isUnavailableBinary: boolean,
  onClickDocument: DocumentItemProps['onClickDocument'],
) {
  const isPropertyChipTarget = (event: ReactMouseEvent) =>
    event.target instanceof Element && event.target.closest('[data-property-chip="true"]') !== null

  if (isUnavailableBinary) {
    return (event: ReactMouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  return (event: ReactMouseEvent) => {
    if (isPropertyChipTarget(event)) return
    onClickDocument(entry, event)
  }
}


function resolveDocumentItemSurfaceStyle({
  isUnavailableBinary,
  isSelected,
  isMultiSelected,
  typeColor,
  typeLightColor,
}: Pick<DocumentItemVisualState, 'isUnavailableBinary' | 'isSelected' | 'isMultiSelected'> & {
  typeColor: string
  typeLightColor: string
}) {
  if (isUnavailableBinary) return BINARY_DOCUMENT_STYLE
  return documentItemStyle(isSelected, isMultiSelected, typeColor, typeLightColor)
}


function resolveDocumentItemTestId({
  isMultiSelected,
  previewKind,
  isUnavailableBinary,
}: Pick<DocumentItemVisualState, 'isMultiSelected' | 'isUnavailableBinary'> & {
  previewKind: FilePreviewKind | null
}) {
  if (isMultiSelected) return 'multi-selected-item'
  if (previewKind) return `${previewKind}-file-item`
  return isUnavailableBinary ? 'binary-file-item' : undefined
}


function resolveDocumentItemTitle({
  previewKind,
  isUnavailableBinary,
}: Pick<DocumentItemVisualState, 'isUnavailableBinary'> & {
  previewKind: FilePreviewKind | null
}) {
  if (previewKind === 'image') return 'Open image preview'
  if (previewKind === 'pdf') return 'Open PDF preview'
  if (previewKind === 'audio') return 'Open audio preview'
  if (previewKind === 'video') return 'Open video preview'
  return isUnavailableBinary ? 'Cannot open this file type' : undefined
}


function resolveDocumentItemSurfaceProps(
  options: DocumentItemVisualState & {
    entry: FileEntry
    previewKind: FilePreviewKind | null
    onClickDocument: DocumentItemProps['onClickDocument']
    onPrefetch?: DocumentItemProps['onPrefetch']
    onContextMenu?: DocumentItemProps['onContextMenu']
    typeColor: string
    typeLightColor: string
    changeStatus?: DocumentItemProps['changeStatus']
  },
): DocumentItemSurfaceProps {
  const {
    entry,
    isUnavailableBinary,
    previewKind,
    isMultiSelected,
    onClickDocument,
    onPrefetch,
    onContextMenu,
    changeStatus,
  } = options
  const draggable = canDragDocument(entry, isUnavailableBinary, changeStatus)

  return {
    className: documentItemClassName(options),
    draggable,
    style: resolveDocumentItemSurfaceStyle(options),
    onClick: createDocumentItemClickHandler(entry, isUnavailableBinary, onClickDocument),
    onContextMenu: onContextMenu ? (event) => onContextMenu(entry, event) : undefined,
    onDragStart: draggable ? (event) => writeDocumentDragData(event.dataTransfer, entry.path) : undefined,
    onMouseEnter: prefetchHandler(entry, onPrefetch),
    testId: resolveDocumentItemTestId({
      isMultiSelected,
      previewKind,
      isUnavailableBinary,
    }),
    title: resolveDocumentItemTitle({ previewKind, isUnavailableBinary }),
  }
}


function DocumentItemRow({
  surfaceProps,
  entryPath,
  isSelected,
  isMultiSelected,
  isHighlighted,
  changeStatus,
  children,
}: {
  surfaceProps: DocumentItemSurfaceProps
  entryPath: string
  isSelected: boolean
  isMultiSelected: boolean
  isHighlighted: boolean
  changeStatus: DocumentItemProps['changeStatus']
  children: ReactNode
}) {
  return (
    <div
      role="option"
      tabIndex={-1}
      aria-selected={isSelected || isMultiSelected}
      className={surfaceProps.className}
      draggable={surfaceProps.draggable}
      style={surfaceProps.style}
      onClick={surfaceProps.onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') event.currentTarget.click()
      }}
      onContextMenu={surfaceProps.onContextMenu}
      onDragStart={surfaceProps.onDragStart}
      onMouseEnter={surfaceProps.onMouseEnter}
      data-testid={surfaceProps.testId}
      data-highlighted={isHighlighted || undefined}
      data-document-path={entryPath}
      data-change-status={changeStatus}
      title={surfaceProps.title}
    >
      {children}
    </div>
  )
}




type DocumentItemVisualState = {
  isUnavailableBinary: boolean
  isSelected: boolean
  isMultiSelected: boolean
  isHighlighted: boolean
}


type DocumentItemRowState = 'binary' | 'multiSelected' | 'selected' | 'highlighted' | 'default'


type DocumentItemSurfaceProps = {
  className: string
  draggable: boolean
  style: CSSProperties
  onClick: MouseEventHandler<HTMLDivElement>
  onContextMenu?: MouseEventHandler<HTMLDivElement>
  onDragStart?: DragEventHandler<HTMLDivElement>
  onMouseEnter?: () => void
  title?: string
  testId?: string
}


export type DocumentItemProps = {
  entry: FileEntry
  isSelected: boolean
  isMultiSelected?: boolean
  isHighlighted?: boolean
  documentStatus?: DocumentStatus
  /** When set, renders in Changes-view style: filename + change type icon */
  changeStatus?: 'modified' | 'added' | 'deleted' | 'untracked' | 'renamed'
  typeEntryMap: Record<string, FileEntry>
  allEntries?: FileEntry[]
  displayPropsOverride?: string[] | null
  onClickDocument: (entry: FileEntry, e: ReactMouseEvent) => void
  onPrefetch?: (entry: FileEntry) => void
  onContextMenu?: (entry: FileEntry, e: ReactMouseEvent) => void
}

function resolveItemTypeColor(entry: FileEntry, typeEntry: FileEntry | undefined, isBinary: boolean, previewKind: FilePreviewKind | null): string {
  if (previewKind !== null) return 'var(--accent-blue)'
  if (isBinary) return 'var(--muted-foreground)'
  return getTypeColor(entry.isA ?? 'Note', typeEntry?.color)
}

function resolveDocumentItemViewState(options: DocumentItemProps) {
  const { entry, isSelected, isMultiSelected = false, isHighlighted = false, documentStatus = 'clean', changeStatus, typeEntryMap, allEntries, displayPropsOverride, onClickDocument } = options
  const isBinary = entry.fileKind === 'binary'
  const previewKind = filePreviewKind(entry)
  const isUnavailableBinary = isBinary && previewKind === null
  const te = typeEntryMap[entry.isA ?? '']
  return {
    entry, isSelected, isMultiSelected, isHighlighted, documentStatus, changeStatus, typeEntryMap, onClickDocument,
    allEntries: allEntries ?? [entry],
    isBinary, previewKind, isUnavailableBinary,
    displayProps: resolveDisplayProps(entry, typeEntryMap, displayPropsOverride),
    typeColor: resolveItemTypeColor(entry, te, isBinary, previewKind),
    typeLightColor: itemLightColor(entry, te),
  }
}

function canDragDocument(entry: FileEntry, unavailable: boolean, changeStatus: DocumentItemProps['changeStatus']): boolean {
  return !unavailable && (entry.fileKind === undefined || entry.fileKind === 'markdown') && changeStatus !== 'deleted'
}

function prefetchHandler(entry: FileEntry, onPrefetch: DocumentItemProps['onPrefetch']) {
  return entry.fileKind !== 'binary' && onPrefetch ? () => onPrefetch(entry) : undefined
}

export function DocumentItem(options: DocumentItemProps) {
  const state = resolveDocumentItemViewState(options)
  const surfaceProps = resolveDocumentItemSurfaceProps({ ...options, ...state })
  return (
    <DocumentItemRow
      surfaceProps={surfaceProps}
      entryPath={state.entry.path}
      isSelected={state.isSelected}
      isMultiSelected={state.isMultiSelected}
      isHighlighted={state.isHighlighted}
      changeStatus={state.changeStatus}
    >
      <DocumentItemContent {...state} />
    </DocumentItemRow>
  )
}

function typeDisplayProps(entry: FileEntry | undefined): string[] {
  return entry?.listPropertiesDisplay ?? []
}

function itemLightColor(entry: FileEntry, typeEntry: FileEntry | undefined): string {
  return getTypeLightColor(entry.isA ?? 'Note', typeEntry?.color)
}
