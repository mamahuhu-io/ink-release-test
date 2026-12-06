import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import type { RecentFolder } from '../models/documentRoots'

export interface DocumentLocations {
  recent_folders: Array<Omit<RecentFolder, 'available'>>
  selected_root: string | null
}

export interface DocumentLocationWrite {
  locations: DocumentLocations
  expectedFolders: DocumentLocations['recent_folders']
  updateSelection: boolean
  selectionCondition?: string | null
}

function tauriCall<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

function checkAvailability(folder: RecentFolder): Promise<RecentFolder> {
  return Promise.resolve().then(() => tauriCall<boolean>('check_document_root_exists', { path: folder.path })).then(
    available => ({ ...folder, available }),
    () => ({ ...folder, available: false }),
  )
}

function resolveLocations(data: DocumentLocations, options: { availability?: 'all' | 'active' } = {}) {
    const folders = data.recent_folders.map((folder): RecentFolder | Promise<RecentFolder> => (
      options.availability === 'active' && folder.path !== data.selected_root
        ? folder : checkAvailability(folder)
    ))
    return Promise.all(folders).then(availableFolders => ({ folders: availableFolders, selectedRoot: data.selected_root }))
}

export function loadDocumentLocations(options: { availability?: 'all' | 'active' } = {}) {
  return tauriCall<DocumentLocations>('load_document_locations', {}).then(data => resolveLocations(data, options))
}

function persistedFolders(folders: readonly RecentFolder[]) {
  return folders.map(folder => ({
      path: folder.path, label: folder.label,
      ...(folder.shortLabel ? { shortLabel: folder.shortLabel } : {}),
      ...(folder.color ? { color: folder.color } : {}),
      ...(folder.icon ? { icon: folder.icon } : {}),
    }))
}

export function saveDocumentLocations(folders: readonly RecentFolder[], selectedRoot: string | null, expectedFolders: readonly RecentFolder[], updateSelection: boolean) {
  const locations: DocumentLocations = {
    recent_folders: persistedFolders(folders),
    selected_root: selectedRoot,
  }
  return tauriCall<DocumentLocations>('save_document_locations', {
    locations, expectedFolders: persistedFolders(expectedFolders), updateSelection,
  }).then(data => resolveLocations(data))
}
