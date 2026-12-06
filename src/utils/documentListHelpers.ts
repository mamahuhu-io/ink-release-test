import type { FileEntry, MetadataQuerySelection, ViewFile } from '../types'
import { APP_STORAGE_KEYS, getAppStorageItem } from '../constants/appStorage'
import { orderInverseRelationshipLabels as sortInverseRelationshipLabels, resolveInverseRelationshipLabel } from './inverseRelationshipLabels'
import { DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY, isOptionalAllDocumentsFileVisible, type AllDocumentsFileVisibility } from './allDocumentsFileVisibility'
import { getDisplayDate } from './fileEntryPresentation'
import { evaluateView } from './viewFilters'
import { viewMatchesSelection } from './viewIdentity'
import { wikilinkTarget, resolveEntry } from './wikilink'
import { buildTypeVisibilityLookup, isSectionEntryVisibleForType } from './typeVisibility'
export { relativeDate, getDisplayDate, formatSubtitle, formatSearchSubtitle } from './fileEntryPresentation'

export type DocumentListFilter = 'open' | 'archived'

export interface FilterEntriesOptions {
  subFilter?: DocumentListFilter
  views?: ViewFile[]
  allDocumentsFileVisibility?: AllDocumentsFileVisibility
}

export interface RelationshipGroup {
  label: string
  entries: FileEntry[]
}

function refMatchesEntry(ref: string, entry: FileEntry): boolean {
  const target = wikilinkTarget(ref).trim()
  if (!target) return false

  if (target.includes('/')) {
    const normalizedTarget = target.replace(/^\/+/, '').replace(/\.md$/, '').toLowerCase()
    return entry.path.toLowerCase().endsWith(`/${normalizedTarget}.md`)
  }

  return resolveEntry([entry], target) !== undefined
}

function refsMatch(refs: string[], entry: FileEntry): boolean {
  return refs.some((ref) => refMatchesEntry(ref, entry))
}

function resolveRefs(refs: string[], entries: FileEntry[]): FileEntry[] {
  return refs
    .map((ref) => resolveEntry(entries, wikilinkTarget(ref)))
    .filter((e): e is FileEntry => e !== undefined)
}

export function sortByModified(a: FileEntry, b: FileEntry): number {
  return (getDisplayDate(b) ?? 0) - (getDisplayDate(a) ?? 0)
}

export type SortOption = 'modified' | 'created' | 'title' | 'status' | `property:${string}`
export type SortDirection = 'asc' | 'desc'

export interface SortConfig {
  option: SortOption
  direction: SortDirection
}

export const DEFAULT_SORT_OPTIONS: SortOption[] = ['modified', 'created', 'title', 'status']

export function getDefaultDirection(option: SortOption): SortDirection {
  if (option === 'modified' || option === 'created') return 'desc'
  return 'asc'
}

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'modified', label: 'Modified' },
  { value: 'created', label: 'Created' },
  { value: 'title', label: 'Title' },
  { value: 'status', label: 'Status' },
]

/** Extract sortable custom property keys from a list of entries. */
export function extractSortableProperties(entries: FileEntry[]): string[] {
  const keys = new Set<string>()
  for (const entry of entries) {
    for (const key of Object.keys(entry.properties)) keys.add(key)
  }
  return [...keys].sort((a, b) => a.localeCompare(b))
}

const STATUS_ORDER: Record<string, number> = {
  Active: 0, Paused: 1, Done: 2, Finished: 3,
}
const STATUS_ORDER_LOOKUP = new Map(Object.entries(STATUS_ORDER))

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}/

function tryParseDate(s: string): number | null {
  if (!ISO_DATE_RE.test(s)) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.getTime()
}

function compareNumericPair(a: unknown, b: unknown): number | null {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0)
  return null
}

function comparePropertyValues(a: unknown, b: unknown): number {
  const numeric = compareNumericPair(a, b)
  if (numeric !== null) return numeric
  const sa = String(a)
  const sb = String(b)
  const da = tryParseDate(sa)
  const db = tryParseDate(sb)
  if (da !== null && db !== null) return da - db
  return sa.localeCompare(sb)
}

function compareEntryProperty(a: FileEntry, b: FileEntry, key: string): number {
  const va = Reflect.get(a.properties, key)
  const vb = Reflect.get(b.properties, key)
  if (va == null && vb == null) return 0
  if (va == null) return 1
  if (vb == null) return -1
  return comparePropertyValues(va, vb)
}

function makePropertyComparator(key: string, flip: number): (a: FileEntry, b: FileEntry) => number {
  return (a, b) => flip * compareEntryProperty(a, b, key)
}

function compareCreated(a: FileEntry, b: FileEntry): number {
  return createdTimestamp(a) - createdTimestamp(b)
}

function compareStatus(a: FileEntry, b: FileEntry): number {
  const sa = statusOrder(a)
  const sb = statusOrder(b)
  if (sa !== sb) return sa - sb
  return (getDisplayDate(b) ?? 0) - (getDisplayDate(a) ?? 0)
}

function compareTitle(a: FileEntry, b: FileEntry): number {
  return stringField(a.title).localeCompare(stringField(b.title))
}

function makeBuiltinComparator(option: string, flip: number): (a: FileEntry, b: FileEntry) => number {
  if (option === 'title') return (a, b) => flip * compareTitle(a, b)
  if (option === 'created') return (a, b) => flip * compareCreated(a, b)
  if (option === 'status') return (a, b) => flip * compareStatus(a, b)
  return (a, b) => flip * ((getDisplayDate(a) ?? 0) - (getDisplayDate(b) ?? 0))
}

export function getSortComparator(option: SortOption, direction?: SortDirection): (a: FileEntry, b: FileEntry) => number {
  const flip = (direction ?? getDefaultDirection(option)) === 'asc' ? 1 : -1
  if (option.startsWith('property:')) return makePropertyComparator(option.slice('property:'.length), flip)
  return makeBuiltinComparator(option, flip)
}

export function loadSortPreferences(): Record<string, SortConfig> {
  try {
    const raw = getAppStorageItem('sortPreferences')
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    const result: Record<string, SortConfig> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        // Migrate old format: bare SortOption string → SortConfig
        const opt = value as SortOption
        Reflect.set(result, key, { option: opt, direction: getDefaultDirection(opt) })
      } else {
        Reflect.set(result, key, value as SortConfig)
      }
    }
    return result
  } catch {
    return {}
  }
}

export function saveSortPreferences(prefs: Record<string, SortConfig>) {
  try {
    localStorage.setItem(APP_STORAGE_KEYS.sortPreferences, JSON.stringify(prefs))
  } catch { /* ignore */ }
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function filenameStemFromEntry(entry: FileEntry): string {
  const filename = stringField(entry.filename)
  if (filename) return filename.replace(/\.md$/, '')

  const pathLeaf = stringField(entry.path).split(/[\\/]/u).pop() ?? ''
  return pathLeaf.replace(/\.md$/, '')
}

function findBacklinks(entity: FileEntry, allEntries: FileEntry[]): FileEntry[] {
  const resolvableEntries = allEntries.map((entry) => ({
    ...entry,
    filename: stringField(entry.filename) || `${filenameStemFromEntry(entry)}.md`,
    title: stringField(entry.title),
    aliases: Array.isArray(entry.aliases) ? entry.aliases : [],
  }))
  return allEntries.filter((entry) => entry.path !== entity.path && entry.outgoingLinks.some(
    (link) => resolveEntry(resolvableEntries, link, entry)?.path === entity.path,
  ))
}

class GroupBuilder {
  readonly groups: RelationshipGroup[] = []
  private readonly entityPath: string
  private readonly allEntries: FileEntry[]

  constructor(entityPath: string, allEntries: FileEntry[]) {
    this.entityPath = entityPath
    this.allEntries = allEntries
  }

  add(label: string, entries: FileEntry[]) {
    const deduped = new Map<string, FileEntry>()
    for (const entry of entries) {
      if (entry.path === this.entityPath || deduped.has(entry.path)) continue
      deduped.set(entry.path, entry)
    }

    if (deduped.size === 0) return
    this.groups.push({ label, entries: [...deduped.values()] })
  }

  addFromRefs(label: string, refs: string[]) {
    this.add(label, resolveRefs(refs, this.allEntries).sort(sortByModified))
  }

  filterAndAdd(label: string, predicate: (e: FileEntry) => boolean) {
    this.add(label, this.allEntries.filter(predicate).sort(sortByModified))
  }
}

function appendInverseRelationshipEntries(
  inverseGroups: Map<string, FileEntry[]>,
  label: string,
  entry: FileEntry,
) {
  const existing = inverseGroups.get(label)
  if (existing) {
    existing.push(entry)
    return
  }

  inverseGroups.set(label, [entry])
}

function appendLegacyInverseRelationshipEntries(
  inverseGroups: Map<string, FileEntry[]>,
  entity: FileEntry,
  entry: FileEntry,
) {
  if (refsMatch(entry.belongsTo, entity)) {
    appendInverseRelationshipEntries(inverseGroups, resolveInverseRelationshipLabel('Belongs to', entry), entry)
  }

  if (refsMatch(entry.relatedTo, entity)) {
    appendInverseRelationshipEntries(inverseGroups, resolveInverseRelationshipLabel('Related to', entry), entry)
  }
}

function appendDynamicInverseRelationshipEntries(
  inverseGroups: Map<string, FileEntry[]>,
  entity: FileEntry,
  entry: FileEntry,
) {
  for (const [key, refs] of Object.entries(entry.relationships)) {
    if (key === 'Type' || !refsMatch(refs, entity)) continue
    appendInverseRelationshipEntries(inverseGroups, resolveInverseRelationshipLabel(key, entry), entry)
  }
}

function orderInverseRelationshipLabels(inverseGroups: Map<string, FileEntry[]>): string[] {
  return sortInverseRelationshipLabels(inverseGroups.keys())
}

function collectInverseRelationshipGroups(
  entity: FileEntry,
  allEntries: FileEntry[],
): RelationshipGroup[] {
  const inverseGroups = new Map<string, FileEntry[]>()

  for (const other of allEntries) {
    if (other.path === entity.path) continue
    appendLegacyInverseRelationshipEntries(inverseGroups, entity, other)
    appendDynamicInverseRelationshipEntries(inverseGroups, entity, other)
  }

  return orderInverseRelationshipLabels(inverseGroups)
    .map((label) => {
      const entries = inverseGroups.get(label)
      if (!entries) return null
      return { label, entries: [...entries].sort(sortByModified) }
    })
    .filter((group): group is RelationshipGroup => group !== null)
}

export function buildRelationshipGroups(
  entity: FileEntry,
  allEntries: FileEntry[],
): RelationshipGroup[] {
  const b = new GroupBuilder(entity.path, allEntries)
  const rels = entity.relationships

  if (entity.isA === 'Type') {
    b.filterAndAdd('Instances', (e) => e.isA === entity.title)
  }

  // Direct relationships first — all keys from entity.relationships take
  // priority so that reverse/computed groups (Children, Events, Referenced by)
  // only show *additional* entries not already covered by a direct property.
  Object.keys(rels)
    .filter((k) => k.toLowerCase() !== 'type')
    .sort((a, b) => a.localeCompare(b))
    .forEach((key) => {
      b.addFromRefs(key, (Reflect.get(rels, key) as string[] | undefined) ?? [])
    })

  for (const group of collectInverseRelationshipGroups(entity, allEntries)) {
    b.add(group.label, group.entries)
  }
  b.add('Backlinks', findBacklinks(entity, allEntries).sort(sortByModified))

  return b.groups
}

const isActive = (e: FileEntry) => !e.archived
const isMarkdown = (e: FileEntry) => e.fileKind === 'markdown' || !e.fileKind
const ATTACHMENTS_FOLDER = 'attachments'

function applySubFilter(entries: FileEntry[], subFilter: DocumentListFilter): FileEntry[] {
  if (subFilter === 'archived') return entries.filter((e) => e.archived)
  return entries.filter(isActive)
}

function isInFolder(entryPath: string, folderRelPath: string): boolean {
  const folderPath = normalizeFolderPath(folderRelPath)
  if (!folderPath) return false
  const normalizedEntryPath = normalizeFolderPath(entryPath)
  return normalizedEntryPath.includes(`/${folderPath}/`) || normalizedEntryPath.startsWith(`${folderPath}/`)
}

function normalizeFolderPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

export function isAllDocumentsEntry(
  entry: FileEntry,
  allDocumentsFileVisibility: AllDocumentsFileVisibility = DEFAULT_ALL_DOCUMENTS_FILE_VISIBILITY,
): boolean {
  if (isMarkdown(entry)) return !isInFolder(entry.path, ATTACHMENTS_FOLDER)
  return isOptionalAllDocumentsFileVisible(entry, allDocumentsFileVisibility)
}

export function filterEntriesForViewFile(entries: FileEntry[], view: ViewFile): FileEntry[] {
  return evaluateView(view.definition, entries.filter(isMarkdown))
}

function filterViewEntries(entries: FileEntry[], selection: Extract<MetadataQuerySelection, { kind: 'view' }>, views?: ViewFile[]): FileEntry[] {
  const view = views?.find((candidate) => viewMatchesSelection(candidate, selection))
  if (!view) return []
  return filterEntriesForViewFile(entries, view)
}

function isDirectRootEntry(entryPath: string, rootPath?: string): boolean {
  const normalizedEntryPath = normalizeFolderPath(entryPath)
  const normalizedRootPath = rootPath ? normalizeFolderPath(rootPath) : ''
  if (!normalizedRootPath) return !normalizedEntryPath.includes('/')
  if (!normalizedEntryPath.startsWith(`${normalizedRootPath}/`)) return false
  const relativePath = normalizedEntryPath.slice(normalizedRootPath.length + 1)
  return relativePath.length > 0 && !relativePath.includes('/')
}

function pathRelativeToRoot(entryPath: string, rootPath?: string): string | null {
  const normalizedRootPath = rootPath ? normalizeFolderPath(rootPath) : ''
  if (!normalizedRootPath) return normalizeFolderPath(entryPath)

  const normalizedEntryPath = normalizeFolderPath(entryPath)
  if (!normalizedEntryPath.startsWith(`${normalizedRootPath}/`)) return null
  return normalizedEntryPath.slice(normalizedRootPath.length + 1)
}

function isEntryInSelectedFolder(entryPath: string, folderRelPath: string, rootPath?: string): boolean {
  const relativeEntryPath = pathRelativeToRoot(entryPath, rootPath)
  return relativeEntryPath ? isInFolder(relativeEntryPath, folderRelPath) : false
}

function filterRootEntries(entries: FileEntry[], rootPath: string | undefined, subFilter?: DocumentListFilter): FileEntry[] {
  const rootEntries = entries.filter((entry) => isDirectRootEntry(entry.path, rootPath))
  return subFilter ? applySubFilter(rootEntries, subFilter) : rootEntries.filter(isActive)
}

function filterFolderEntries(entries: FileEntry[], selection: Extract<MetadataQuerySelection, { kind: 'folder' }>, subFilter?: DocumentListFilter): FileEntry[] {
  if (!selection.path) return filterRootEntries(entries, selection.rootPath, subFilter)
  // Folder view shows ALL files (text + binary), not just markdown
  const folderEntries = entries.filter((entry) => isEntryInSelectedFolder(entry.path, selection.path, selection.rootPath))
  return subFilter ? applySubFilter(folderEntries, subFilter) : folderEntries.filter(isActive)
}

function filterSectionGroupEntries(entries: FileEntry[], type: string, subFilter?: DocumentListFilter): FileEntry[] {
  const typeVisibility = buildTypeVisibilityLookup(entries)
  const typeEntries = entries.filter((entry) => isSectionEntryVisibleForType(entry, type, typeVisibility))
  return subFilter ? applySubFilter(typeEntries, subFilter) : typeEntries.filter(isActive)
}

function filterTopLevelEntries(
  entries: FileEntry[],
  selection: Extract<MetadataQuerySelection, { kind: 'filter' }>,
  options: FilterEntriesOptions,
): FileEntry[] {
  const filterableEntries = selection.filter === 'all'
    ? entries.filter((entry) => isAllDocumentsEntry(entry, options.allDocumentsFileVisibility))
    : entries.filter(isMarkdown)
  if (selection.filter === 'all' && options.subFilter) return applySubFilter(filterableEntries, options.subFilter)
  return filterByFilterType(filterableEntries, selection.filter)
}

function filterByKind(
  entries: FileEntry[],
  selection: MetadataQuerySelection,
  options: FilterEntriesOptions,
): FileEntry[] {
  if (selection.kind === 'entity') return []
  if (selection.kind === 'view') return filterViewEntries(entries, selection, options.views)
  if (selection.kind === 'folder') return filterFolderEntries(entries, selection, options.subFilter)
  if (selection.kind === 'sectionGroup') return filterSectionGroupEntries(entries, selection.type, options.subFilter)
  return filterTopLevelEntries(entries, selection, options)
}

function filterByFilterType(entries: FileEntry[], filter: string): FileEntry[] {
  if (filter === 'all') return entries.filter(isActive)
  if (filter === 'archived') return entries.filter((e) => e.archived)
  if (filter === 'favorites') return entries.filter((e) => e.favorite && !e.archived)
  if (filter === 'pulse') return []
  return []
}

export function filterEntries(
  entries: FileEntry[],
  selection: MetadataQuerySelection,
  options: FilterEntriesOptions = {},
): FileEntry[] {
  return filterByKind(entries, selection, options)
}

function createdTimestamp(entry: FileEntry): number {
  return entry.createdAt ?? entry.modifiedAt ?? 0
}

function statusOrder(entry: FileEntry): number {
  return STATUS_ORDER_LOOKUP.get(entry.status ?? '') ?? 999
}
