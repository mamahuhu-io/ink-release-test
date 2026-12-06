
import type { FileEntry, FilePropertyValue, FrontmatterValue } from '../types'





import type { FrontmatterOpOptions } from './frontmatterOps'
import { findByFilePath } from '../utils/filePathIdentity'

import { canonicalFrontmatterKey } from '../utils/systemMetadata'
import type { ActionHistoryController } from './useActionHistory'



interface FrontmatterSnapshotMutation {
  entries: readonly FileEntry[]
  path: string
  key: string
}


export interface FrontmatterSnapshot {
  exists: boolean
  value?: FrontmatterValue
}


export const ABSENT_FRONTMATTER: FrontmatterSnapshot = { exists: false }


function presentFrontmatter(value: FrontmatterValue | undefined): FrontmatterSnapshot {
  return value === undefined ? ABSENT_FRONTMATTER : { exists: true, value }
}


function propertyFrontmatterValue(value: FilePropertyValue | undefined): FrontmatterValue | undefined {
  if (value === undefined) return undefined
  if (Array.isArray(value)) return value.map(String)
  return value
}


function presentStringList(values: readonly string[]): FrontmatterSnapshot {
  return values.length > 0 ? { exists: true, value: [...values] } : ABSENT_FRONTMATTER
}


function presentNullable(value: string | number | boolean | null | undefined): FrontmatterSnapshot {
  return value === null || value === undefined ? ABSENT_FRONTMATTER : { exists: true, value }
}


function presentNonEmptyString(value: string): FrontmatterSnapshot {
  return value ? { exists: true, value } : ABSENT_FRONTMATTER
}


function presentBooleanFlag(value: boolean): FrontmatterSnapshot {
  return value ? { exists: true, value: true } : ABSENT_FRONTMATTER
}


type FrontmatterSnapshotReader = (entry: FileEntry) => FrontmatterSnapshot


const ENTRY_FRONTMATTER_SNAPSHOT_READERS = new Map<string, FrontmatterSnapshotReader>([
  ['title', (entry) => presentNonEmptyString(entry.title)],
  ['type', (entry) => presentNullable(entry.isA)],
  ['is_a', (entry) => presentNullable(entry.isA)],
  ['status', (entry) => presentNullable(entry.status)],
  ['color', (entry) => presentNullable(entry.color)],
  ['_icon', (entry) => presentNullable(entry.icon)],
  ['_sidebar_label', (entry) => presentNullable(entry.sidebarLabel)],
  ['aliases', (entry) => presentStringList(entry.aliases)],
  ['belongs_to', (entry) => presentStringList(entry.belongsTo)],
  ['related_to', (entry) => presentStringList(entry.relatedTo)],
  ['_archived', (entry) => presentBooleanFlag(entry.archived)],
  ['_order', (entry) => presentNullable(entry.order)],
  ['template', (entry) => presentNullable(entry.template)],
  ['_sort', (entry) => presentNullable(entry.sort)],
  ['view', (entry) => presentNullable(entry.view)],
  ['_width', (entry) => presentNullable(entry.documentWidth)],
  ['visible', (entry) => (entry.visible === false ? { exists: true, value: false } : ABSENT_FRONTMATTER)],
  ['_organized', (entry) => presentBooleanFlag(entry.organized)],
  ['_favorite', (entry) => presentBooleanFlag(entry.favorite)],
  ['_favorite_index', (entry) => presentNullable(entry.favoriteIndex)],
  ['_list_properties_display', (entry) => presentStringList(entry.listPropertiesDisplay)],
])


function frontmatterSnapshotFromProperties(
  properties: FileEntry['properties'],
  canonicalKey: string,
): FrontmatterSnapshot {
  const property = Object.entries(properties).find(([key]) => canonicalFrontmatterKey(key) === canonicalKey)
  return presentFrontmatter(propertyFrontmatterValue(property?.[0] ? property[1] : undefined))
}


function frontmatterSnapshotFromEntry(entry: FileEntry, key: string): FrontmatterSnapshot {
  const canonicalKey = canonicalFrontmatterKey(key)
  const readSnapshot = ENTRY_FRONTMATTER_SNAPSHOT_READERS.get(canonicalKey)
  return readSnapshot ? readSnapshot(entry) : frontmatterSnapshotFromProperties(entry.properties, canonicalKey)
}


export function frontmatterSnapshotForMutation({ entries, path, key }: FrontmatterSnapshotMutation): FrontmatterSnapshot {
  const entry = findByFilePath(entries, path)
  return entry ? frontmatterSnapshotFromEntry(entry, key) : ABSENT_FRONTMATTER
}


export function shouldRecordFrontmatterHistory(
  actionHistory: ActionHistoryController,
  options?: FrontmatterOpOptions,
): boolean {
  return !options?.silent && !actionHistory.isReplaying()
}
