import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFolderRegistry } from './useFolderRegistry'
import type { DocumentLocations, DocumentLocationWrite } from '../utils/documentLocationsStore'
import { createMockDocumentLocations } from '../mock-tauri/mockDocumentLocations'
import { pickFolder } from '../utils/folderPicker'

let locations: DocumentLocations
let saveError: Error | null = null
let loadError: Error | null = null
let available = true
let availabilityCheck: ((path: string) => Promise<boolean>) | null = null
let canonicalPath: string | null = null
let externalFolder: { path: string; label: string } | null = null
let selectionAfterCommit: string | null = null
const onSwitch = vi.fn()
const onToast = vi.fn()
function persistLocations(next: DocumentLocations) {
    if (saveError) throw saveError
    locations = structuredClone(next)
    if (canonicalPath && locations.selected_root) {
      locations.selected_root = canonicalPath
      locations.recent_folders = locations.recent_folders.map(folder => ({ ...folder, path: canonicalPath ?? folder.path }))
    }
}
const call = vi.fn(async (command: string, args?: Record<string, unknown>) => {
  if (command === 'load_document_locations') {
    if (loadError) throw loadError
    return structuredClone(locations)
  }
  if (command === 'save_document_locations') {
    if (externalFolder) {
      locations.recent_folders.push(externalFolder)
      externalFolder = null
      throw 'DOCUMENT_LOCATIONS_CONFLICT'
    }
    persistLocations(createMockDocumentLocations(locations).save(args as DocumentLocationWrite))
    const committed = structuredClone(locations)
    if (selectionAfterCommit) locations.selected_root = selectionAfterCommit
    return committed
  }
  if (command === 'get_default_vault_path') return '/starter'
  if (command === 'check_document_root_exists') return availabilityCheck?.(String(args?.path)) ?? available
  if (command === 'create_document_folder') return args?.targetPath
  return null
})

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
  mockInvoke: (command: string, args?: Record<string, unknown>) => call(command, args),
}))
vi.mock('../utils/folderPicker', () => ({ pickFolder: vi.fn() }))

async function renderRegistry() {
  const hook = renderHook(() => useFolderRegistry({ onSwitch, onToast, locale: 'en' }))
  await waitFor(() => expect(hook.result.current.loaded).toBe(true))
  onSwitch.mockClear()
  return hook
}

function delayAvailability(path: string) {
  let release: () => void = () => undefined
  const pending = new Promise<boolean>(resolve => { release = () => resolve(true) })
  availabilityCheck = async candidate => candidate === path ? pending : available
  return release
}

beforeEach(() => {
  vi.clearAllMocks()
  locations = { recent_folders: [], selected_root: null }
  saveError = null
  loadError = null
  available = true
  availabilityCheck = null
  canonicalPath = null
  externalFolder = null
  selectionAfterCommit = null
})

describe('explicit folder registration', () => {
  it('reapplies a registration to the latest history after another process writes', async () => {
    const { result } = await renderRegistry()
    externalFolder = { path: '/external', label: 'External' }
    await act(async () => { await result.current.selectFolder('/local') })
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/external', '/local'])
    expect(result.current.selectedRoot).toBe('/local')
  })

  it('keeps its committed selection when another window selects a root immediately afterwards', async () => {
    const { result } = await renderRegistry()
    selectionAfterCommit = '/other-window'
    await act(async () => { await result.current.selectFolder('/local') })
    expect(locations.selected_root).toBe('/other-window')
    expect(result.current.selectedRoot).toBe('/local')
  })

  it('retains independent registrations from two renderer instances', async () => {
    const first = await renderRegistry()
    const second = await renderRegistry()
    await act(async () => { await first.result.current.selectFolder('/one') })
    await act(async () => { await second.result.current.selectFolder('/two') })
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/one', '/two'])
    expect(first.result.current.selectedRoot).toBe('/one')
    expect(second.result.current.selectedRoot).toBe('/two')
  })
  it('preserves selection intent order when the first availability check is slow', async () => {
    const { result } = await renderRegistry()
    const release = delayAvailability('/one')
    const operations: Promise<void>[] = []
    await act(async () => {
      operations.push(result.current.selectFolder('/one'), result.current.selectFolder('/two'))
    })
    await act(async () => { release(); await Promise.all(operations) })
    expect(result.current.selectedRoot).toBe('/two')
    expect(locations.selected_root).toBe('/two')
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/one', '/two'])
  })

  it('does not resurrect a folder removed after its selection request', async () => {
    locations = { recent_folders: [{ path: '/one', label: 'One' }], selected_root: null }
    const { result } = await renderRegistry()
    const release = delayAvailability('/one')
    const operations: Promise<void>[] = []
    await act(async () => {
      operations.push(result.current.selectFolder('/one'), result.current.removeFolder('/one'))
    })
    await act(async () => { release(); await Promise.all(operations) })
    expect(result.current.selectedRoot).toBeNull()
    expect(locations.recent_folders).toEqual([])
    expect(locations.selected_root).toBeNull()
  })

  it('does not implicitly open or register an existing starter folder', async () => {
    const { result } = await renderRegistry()
    expect((result.current.selectedRoot ?? '')).toBe('')
    expect(result.current.recentFolders).toEqual([])
    expect(call).not.toHaveBeenCalledWith('get_default_vault_path', expect.anything())
  })

  it('clears the selected root when removed instead of choosing another recent folder', async () => {
    locations = {
      recent_folders: [{ path: '/one', label: 'One' }, { path: '/two', label: 'Two' }],
      selected_root: '/one',
    }
    const { result } = await renderRegistry()
    await act(async () => { await result.current.removeFolder('/one') })
    expect(result.current.selectedRoot).toBeNull()
    expect((result.current.selectedRoot ?? '')).toBe('')
    expect(locations.selected_root).toBeNull()
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/two'])
  })

  it('retains both folders when registrations overlap without selecting either', async () => {
    const { result } = await renderRegistry()
    await act(async () => {
      await Promise.all([
        result.current.registerFolder('/one', 'One', { select: false }),
        result.current.registerFolder('/two', 'Two', { select: false }),
      ])
    })
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/one', '/two'])
    expect(result.current.selectedRoot).toBeNull()
    expect(onSwitch).not.toHaveBeenCalled()
  })

  it('restores only the persisted selection and records availability without inventing folders', async () => {
    locations = { recent_folders: [{ path: '/missing', label: 'Missing' }], selected_root: '/missing' }
    available = false
    const { result } = await renderRegistry()
    expect(result.current.selectedRoot).toBe('/missing')
    expect(result.current.recentFolders).toEqual([{ path: '/missing', label: 'Missing', available: false }])
    expect(call).toHaveBeenCalledWith('sync_document_root_mcp_bridge', { documentRootPath: '/missing' })
  })

  it('persists before switching and adopts the backend canonical path', async () => {
    const { result } = await renderRegistry()
    canonicalPath = '/canonical'
    await act(async () => { await result.current.selectFolder('/alias') })
    expect(result.current.selectedRoot).toBe('/canonical')
    expect(locations.selected_root).toBe('/canonical')
    expect(onSwitch).toHaveBeenCalledOnce()
    expect(call).toHaveBeenCalledWith('sync_document_root_mcp_bridge', { documentRootPath: '/canonical' })
  })

  it('keeps selection and tabs when registration or removal cannot be persisted', async () => {
    locations = { recent_folders: [{ path: '/one', label: 'One' }], selected_root: '/one' }
    const { result } = await renderRegistry()
    saveError = new Error('Disk full')
    await act(async () => {
      await expect(result.current.selectFolder('/two')).rejects.toBe(saveError)
      await expect(result.current.removeFolder('/one')).rejects.toBe(saveError)
    })
    expect(result.current.selectedRoot).toBe('/one')
    expect(result.current.recentFolders.map(folder => folder.path)).toEqual(['/one'])
    expect(onSwitch).not.toHaveBeenCalled()
    saveError = null
    await act(async () => { await result.current.selectFolder('/two') })
    expect(result.current.selectedRoot).toBe('/two')
  })

  it('does not overwrite registry data after a failed initial read', async () => {
    loadError = new Error('Unreadable registry')
    const { result } = await renderRegistry()
    await act(async () => { await expect(result.current.selectFolder('/new')).rejects.toBe(loadError) })
    expect(call).not.toHaveBeenCalledWith('save_document_locations', expect.anything())
    expect(onToast).toHaveBeenCalledWith('Folder operation failed: Unreadable registry')
  })

  it('rejects unavailable and empty folders without changing persisted history', async () => {
    const { result } = await renderRegistry()
    available = false
    await act(async () => {
      await expect(result.current.selectFolder('/missing')).rejects.toThrow('Path does not exist')
      await expect(result.current.registerFolder('', '', { verifyAvailability: false })).rejects.toThrow()
    })
    expect(locations.recent_folders).toEqual([])
    expect(onSwitch).not.toHaveBeenCalled()
  })

  it('deduplicates registration while preserving an existing custom label', async () => {
    const { result } = await renderRegistry()
    await act(async () => {
      await result.current.registerFolder('/one', 'Custom')
      await result.current.selectFolder('/one')
    })
    expect(locations.recent_folders).toEqual([{ path: '/one', label: 'Custom' }])
    expect(onSwitch).toHaveBeenCalledOnce()
  })

  it('opens and creates folders through the translated native picker', async () => {
    const { result } = await renderRegistry()
    vi.mocked(pickFolder).mockResolvedValueOnce('/existing').mockResolvedValueOnce('/new')
    await act(async () => {
      await result.current.openFolder()
      await result.current.createFolder()
    })
    expect(pickFolder).toHaveBeenNthCalledWith(1, 'Open folder')
    expect(pickFolder).toHaveBeenNthCalledWith(2, 'Create folder')
    expect(result.current.selectedRoot).toBe('/new')
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/existing', '/new'])
  })

  it('leaves state untouched when the picker is cancelled or fails', async () => {
    const { result } = await renderRegistry()
    vi.mocked(pickFolder).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Picker blocked'))
    await act(async () => {
      await result.current.openFolder()
      await expect(result.current.createFolder()).rejects.toThrow('Picker blocked')
    })
    expect(result.current.recentFolders).toEqual([])
    expect(onSwitch).not.toHaveBeenCalled()
  })

  it('refreshes externally registered folders without adopting an external selection', async () => {
    locations = { recent_folders: [{ path: '/one', label: 'One' }], selected_root: '/one' }
    const { result, unmount } = await renderRegistry()
    locations = { recent_folders: [{ path: '/two', label: 'Two' }], selected_root: '/two' }
    act(() => window.dispatchEvent(new CustomEvent('ink:document-locations-changed')))
    await waitFor(() => expect(result.current.recentFolders[0]?.path).toBe('/two'))
    expect(result.current.selectedRoot).toBe('/one')
    expect(onSwitch).not.toHaveBeenCalled()
    unmount()
    call.mockClear()
    act(() => window.dispatchEvent(new CustomEvent('ink:document-locations-changed')))
    expect(call).not.toHaveBeenCalled()
  })

  it('updates presentation without accepting path or authority changes', async () => {
    locations = { recent_folders: [{ path: '/one', label: 'One' }], selected_root: '/one' }
    const { result } = await renderRegistry()
    await act(async () => {
      await result.current.updateFolderIdentity('/one', { path: '/other', label: 'Renamed', color: 'blue', available: false })
    })
    expect(locations.recent_folders).toEqual([{ path: '/one', label: 'Renamed', color: 'blue' }])
    expect(result.current.selectedRoot).toBe('/one')
    expect(onSwitch).not.toHaveBeenCalled()
  })

  it('reorders only a complete set of unique registered paths', async () => {
    locations = { recent_folders: [{ path: '/one', label: 'One' }, { path: '/two', label: 'Two' }], selected_root: '/one' }
    const { result } = await renderRegistry()
    await act(async () => {
      await result.current.reorderFolders(['/two', '/two'])
      await result.current.reorderFolders(['/unknown', '/one'])
      await result.current.reorderFolders(['/one'])
    })
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/one', '/two'])
    await act(async () => { await result.current.reorderFolders(['/two', '/one']) })
    expect(locations.recent_folders.map(folder => folder.path)).toEqual(['/two', '/one'])
    expect(result.current.selectedRoot).toBe('/one')
  })
})
