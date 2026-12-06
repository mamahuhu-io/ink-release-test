import type { FileEntry } from '../types'

export interface NewEntryParams {
  path: string
  slug: string
  title: string
}

export function buildNewEntry({ path, slug, title }: NewEntryParams): FileEntry {
  const now = Math.floor(Date.now() / 1000)
  return {
    path,
    filename: `${slug}.md`,
    title,
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: now,
    createdAt: now,
    fileSize: 0,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    outgoingLinks: [],
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    properties: {},
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    hasH1: false,
  }
}

/** Convert a filename slug to a human-readable title (hyphens → spaces, title case). */
export function slug_to_title(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export interface DocumentContentParams {
  title: string | null
}

export function buildDocumentContent({ title }: DocumentContentParams): string {
  return title ? `# ${title}\n` : ''
}
