import type { FileEntry } from '../types'
import {
  DEFAULT_DATE_DISPLAY_FORMAT,
  formatTimestampForDateDisplay,
  type DateDisplayFormat,
} from './dateDisplay'

export function relativeDate(ts: number | null): string {
  if (!ts) return ''
  const now = Math.floor(Date.now() / 1000)
  const diff = now - ts
  if (diff < 0) {
    const date = new Date(ts * 1000)
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`
  const date = new Date(ts * 1000)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function getDisplayDate(entry: FileEntry): number | null {
  return entry.modifiedAt ?? entry.createdAt
}

export function formatSubtitle(
  entry: FileEntry,
  dateDisplayFormat: DateDisplayFormat = DEFAULT_DATE_DISPLAY_FORMAT,
): string {
  const parts: string[] = []
  const date = getDisplayDate(entry)
  if (date) parts.push(formatTimestampForDateDisplay(date, dateDisplayFormat))
  if (entry.wordCount > 0) {
    parts.push(`${entry.wordCount.toLocaleString('en-US')} words`)
  } else {
    parts.push('Empty')
  }
  if (entry.outgoingLinks.length > 0) {
    parts.push(`${entry.outgoingLinks.length} ${entry.outgoingLinks.length === 1 ? 'link' : 'links'}`)
  }
  return parts.join(' \u00b7 ')
}

function wasCreatedBeforeLastModification(entry: FileEntry): boolean {
  return !!(entry.createdAt && entry.modifiedAt && entry.createdAt !== entry.modifiedAt)
}

export function formatSearchSubtitle(
  entry: FileEntry,
  dateDisplayFormat: DateDisplayFormat = DEFAULT_DATE_DISPLAY_FORMAT,
): string {
  const parts: string[] = []
  const modified = entry.modifiedAt ?? entry.createdAt
  if (modified) parts.push(formatTimestampForDateDisplay(modified, dateDisplayFormat))
  const created = entry.createdAt
  if (created && wasCreatedBeforeLastModification(entry)) {
    parts.push(`Created ${formatTimestampForDateDisplay(created, dateDisplayFormat)}`)
  }
  if (entry.wordCount > 0) {
    parts.push(`${entry.wordCount.toLocaleString('en-US')} words`)
  } else {
    parts.push('Empty')
  }
  if (entry.outgoingLinks.length > 0) {
    parts.push(`${entry.outgoingLinks.length} ${entry.outgoingLinks.length === 1 ? 'link' : 'links'}`)
  }
  return parts.join(' \u00b7 ')
}
