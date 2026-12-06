import type { FileEntry } from '../types'

export const MOCK_TIMESTAMP = Date.now() / 1000

type MockEntryDetails = Pick<FileEntry, 'path' | 'filename' | 'title' | 'isA' | 'modifiedAt' | 'createdAt' | 'fileSize' | 'snippet' | 'wordCount'> & Partial<FileEntry>

export function makeMockEntry(details: MockEntryDetails): FileEntry {
  return {
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    outgoingLinks: [],
    properties: {},
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    hasH1: false,
    ...details,
  }
}

