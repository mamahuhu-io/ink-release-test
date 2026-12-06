import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useViewMode } from './useViewMode'
import { bindDocumentRootPreferencesStore, getDocumentRootPreferences, resetDocumentRootPreferencesStore } from '../utils/documentRootPreferencesStore'

vi.mock('../mock-tauri/index', () => ({
  isTauri: () => false,
}))

describe('useViewMode', () => {
  beforeEach(() => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      { zoom: null, view_mode: null, editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
  })

  it('defaults to "all" when no stored value', () => {
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('all')
    expect(result.current.sidebarVisible).toBe(true)
    expect(result.current.documentListVisible).toBe(true)
  })

  it('loads persisted view mode from document root config', () => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      { zoom: null, view_mode: 'editor-only', editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('editor-only')
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.documentListVisible).toBe(false)
  })

  it('setViewMode updates state and persists to document root config', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-list'))
    expect(result.current.viewMode).toBe('editor-list')
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.documentListVisible).toBe(true)
    expect(getDocumentRootPreferences().view_mode).toBe('editor-list')
  })

  it('editor-only hides both sidebar and note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-only'))
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.documentListVisible).toBe(false)
  })

  it('editor-list hides sidebar but shows note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-list'))
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.documentListVisible).toBe(true)
  })

  it('all mode shows both sidebar and note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-only'))
    act(() => result.current.setViewMode('all'))
    expect(result.current.sidebarVisible).toBe(true)
    expect(result.current.documentListVisible).toBe(true)
  })

  it('ignores invalid document root config values', () => {
    resetDocumentRootPreferencesStore()
    bindDocumentRootPreferencesStore(
      { zoom: null, view_mode: 'garbage' as never, editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('all')
  })
})
