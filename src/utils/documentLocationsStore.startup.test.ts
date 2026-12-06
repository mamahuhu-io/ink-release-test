import { describe, expect, it, vi } from 'vitest'
import { loadDocumentLocations, saveDocumentLocations } from './documentLocationsStore'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../mock-tauri/index', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

describe('document locations', () => {
  it('returns the selected folder while an unrelated availability check is stalled', async () => {
    invoke.mockImplementation(async (command: string, args?: { path: string }) => {
      if (command === 'load_document_locations') return {
        recent_folders: [{ path: '/active', label: 'Active' }, { path: '/slow', label: 'Slow' }],
        selected_root: '/active',
      }
      if (args?.path === '/slow') return new Promise<boolean>(() => {})
      return true
    })
    const loaded = await loadDocumentLocations({ availability: 'active' })
    expect(loaded.selectedRoot).toBe('/active')
    expect(loaded.folders[0].available).toBe(true)
    expect(loaded.folders[1].available).toBeUndefined()
    expect(invoke).not.toHaveBeenCalledWith('check_document_root_exists', { path: '/slow' })
  }, 1000)
})

it('persists only recent-folder presentation fields and explicit selection', async () => {
  invoke.mockImplementation(async (command: string, args?: { locations: { recent_folders: unknown[]; selected_root: null } }) => command === 'save_document_locations' ? args?.locations : true)
  const folder = { path: '/docs', label: 'Docs', shortLabel: 'D', color: 'green', icon: 'folder', available: false, mounted: true, managedDefault: true }
  await saveDocumentLocations([folder], null, [], false)
  expect(invoke).toHaveBeenCalledWith('save_document_locations', { expectedFolders: [], updateSelection: false, locations: {
    recent_folders: [{ path: '/docs', label: 'Docs', shortLabel: 'D', color: 'green', icon: 'folder' }],
    selected_root: null,
  } })
})
