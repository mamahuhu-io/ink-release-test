import type { FileEntry, DocumentNavigationSelection, ModifiedFile, DocumentStatus } from '../../types'
import { translate, type AppLocale } from '../../lib/i18n'
import { filenameStemToTitle } from '../../utils/documentTitle'
import { documentRelativePathLabel } from '../../utils/filePathIdentity'

export interface DeletedDocumentEntry extends FileEntry {
  __deletedDocumentPreview: true
  __deletedRelativePath: string
  __changeAddedLines: number | null
  __changeDeletedLines: number | null
  __changeBinary: boolean
}

const FILTER_TITLE_KEYS = {
  changes: 'documentList.title.changes',
  pulse: 'documentList.title.history',
  all: 'documentList.title.documents',
} as const

export function resolveHeaderTitle(selection: DocumentNavigationSelection, locale: AppLocale = 'en'): string {
  if (selection.kind === 'folder')
    return selection.path
      ? documentRelativePathLabel(selection.path)
      : translate(locale, 'documentList.title.documents')
  return translate(locale, FILTER_TITLE_KEYS[selection.filter])
}

function searchableTitle(entry: { title?: unknown }): string {
  return typeof entry.title === 'string' ? entry.title : ''
}

export function filterByQuery<T extends { title?: unknown }>(items: T[], query: string): T[] {
  return query ? items.filter((e) => searchableTitle(e).toLowerCase().includes(query)) : items
}

export interface ClickActions {
  onReplace: (entry: FileEntry) => void
  onModifiedOpen?: (entry: FileEntry) => void
  onOpenInNewWindow?: (entry: FileEntry) => void
  multiSelect: { selectRange: (path: string) => void; clear: () => void; setAnchor: (path: string) => void }
}

function usesCommandModifier(event: Pick<React.MouseEvent, 'metaKey' | 'ctrlKey'>): boolean {
  return event.metaKey || event.ctrlKey
}

function isOpenInNewWindowClick(event: Pick<React.MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey'>): boolean {
  return usesCommandModifier(event) && event.shiftKey
}

function isRangeSelectionClick(event: Pick<React.MouseEvent, 'shiftKey'>): boolean {
  return event.shiftKey
}

function isModifiedOpenClick(event: Pick<React.MouseEvent, 'metaKey' | 'ctrlKey'>, actions: ClickActions): boolean {
  return usesCommandModifier(event) && Boolean(actions.onModifiedOpen)
}

export function routeDocumentClick(entry: FileEntry, e: React.MouseEvent, actions: ClickActions) {
  if (isOpenInNewWindowClick(e)) {
    actions.onOpenInNewWindow?.(entry)
    return
  }

  if (isRangeSelectionClick(e)) {
    actions.multiSelect.selectRange(entry.path)
    return
  }

  actions.multiSelect.clear()
  if (isModifiedOpenClick(e, actions)) {
    actions.onModifiedOpen?.(entry)
    return
  }

  actions.multiSelect.setAnchor(entry.path)
  actions.onReplace(entry)
}

export function createDocumentStatusResolver(
  getDocumentStatus: ((path: string) => DocumentStatus) | undefined,
  modifiedFiles: ModifiedFile[] | undefined,
  modifiedPathSet: Set<string>
): (path: string) => DocumentStatus {
  if (modifiedFiles && modifiedFiles.length > 0) {
    return (path: string) => {
      const explicitStatus = getDocumentStatus?.(path)
      if (explicitStatus && explicitStatus !== 'clean') return explicitStatus

      const modifiedFile = modifiedFiles.find((file) => file.path === path)
      if (modifiedFile?.status === 'added' || modifiedFile?.status === 'untracked') return 'new'
      return modifiedPathSet.has(path) ? 'modified' : 'clean'
    }
  }
  if (getDocumentStatus) return getDocumentStatus
  return () => 'clean'
}

export function toggleSetMember<T>(set: Set<T>, member: T): Set<T> {
  const next = new Set(set)
  if (next.has(member)) next.delete(member)
  else next.add(member)
  return next
}

export function isModifiedEntry(path: string, pathSet: Set<string>, suffixes: string[]): boolean {
  if (pathSet.has(path)) return true
  return suffixes.some((suffix) => path.endsWith(suffix))
}

export function isDeletedDocumentEntry(entry: FileEntry): entry is DeletedDocumentEntry {
  return '__deletedDocumentPreview' in entry && entry.__deletedDocumentPreview === true
}

function matchesModifiedFile(entry: FileEntry, file: ModifiedFile): boolean {
  return entry.path === file.path || entry.path.endsWith(`/${file.relativePath}`)
}

function applyChangeStats<T extends FileEntry>(entry: T, file: ModifiedFile): T {
  return {
    ...entry,
    __changeAddedLines: file.addedLines ?? null,
    __changeDeletedLines: file.deletedLines ?? null,
    __changeBinary: Boolean(file.binary),
  }
}

function createDeletedDocumentEntry(file: ModifiedFile): DeletedDocumentEntry {
  const filename = file.relativePath.split('/').pop() ?? file.relativePath
  return {
    path: file.path,
    filename,
    title: filenameStemToTitle(filename),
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
    __deletedRelativePath: file.relativePath,
    __changeAddedLines: file.addedLines ?? null,
    __changeDeletedLines: file.deletedLines ?? null,
    __changeBinary: Boolean(file.binary),
  }
}

export function buildChangesEntries(entries: FileEntry[], modifiedFiles: ModifiedFile[] | undefined): FileEntry[] {
  if (!modifiedFiles || modifiedFiles.length === 0) return []

  const liveEntries = entries.flatMap((entry) => {
    const file = modifiedFiles.find(
      (candidate) => candidate.status !== 'deleted' && matchesModifiedFile(entry, candidate)
    )
    return file ? [applyChangeStats(entry, file)] : []
  })

  const deletedEntries = modifiedFiles
    .filter((file) => file.status === 'deleted')
    .filter((file) => !entries.some((entry) => matchesModifiedFile(entry, file)))
    .map(createDeletedDocumentEntry)

  return [...liveEntries, ...deletedEntries]
}

function collectDeletedDiffLines(diff: string): string[] {
  const lines: string[] = []
  let inHunk = false
  for (const line of diff.split('\n')) {
    if (line.startsWith('@@')) {
      inHunk = true
      continue
    }
    const content = deletedDiffContent(line, inHunk)
    if (content !== null) lines.push(content)
  }
  return lines
}

export function extractDeletedContentFromDiff(diff: string): string | null {
  const lines = collectDeletedDiffLines(diff)
  return lines.length > 0 ? lines.join('\n') : null
}

function deletedDiffContent(line: string, inHunk: boolean): string | null {
  if (!inHunk || line.startsWith('\\')) return null
  if (line.startsWith('-')) return line.slice(1)
  if (line.startsWith(' ')) return line.slice(1)
  return null
}
