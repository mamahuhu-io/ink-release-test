import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useDocumentRootPreferences } from './useDocumentRootPreferences'
import { resetDocumentRootPreferencesStore } from '../utils/documentRootPreferencesStore'
import { getTagColorKey } from '../utils/tagStyles'

beforeEach(() => {
  localStorage.clear()
  resetDocumentRootPreferencesStore()
})

afterEach(() => {
  cleanup()
  resetDocumentRootPreferencesStore()
  localStorage.clear()
})

describe('document directory preferences', () => {
  it('does not import global legacy preferences or write a migration marker on open', () => {
    const legacyRootPreferences = JSON.stringify({ zoom: 1.7 })
    localStorage.setItem('ink:vault-config:/documents', legacyRootPreferences)
    localStorage.setItem('ink:zoom-level', '130')
    localStorage.setItem('ink:view-mode', 'all')
    localStorage.setItem('ink:tag-color-overrides', JSON.stringify({ work: 'red' }))
    const { result } = renderHook(() => useDocumentRootPreferences('/documents'))
    expect(result.current.config.zoom).toBeNull()
    expect(result.current.config.view_mode).toBeNull()
    expect(result.current.config.tag_colors).toBeNull()
    expect(getTagColorKey('work')).toBeNull()
    expect(localStorage.getItem('ink:document-root-preferences:/documents')).toBeNull()
    expect(localStorage.getItem('ink:config-migrated-to-vault')).toBeNull()
    expect(localStorage.getItem('ink:zoom-level')).toBe('130')
    expect(localStorage.getItem('ink:vault-config:/documents')).toBe(legacyRootPreferences)
  })

  it('loads existing directory preferences without rewriting them', () => {
    const saved = JSON.stringify({ zoom: 1.2, tag_colors: { work: 'blue' } })
    localStorage.setItem('ink:document-root-preferences:/documents', saved)
    const { result } = renderHook(() => useDocumentRootPreferences('/documents'))
    expect(result.current.config.zoom).toBe(1.2)
    expect(getTagColorKey('work')).toBe('blue')
    expect(localStorage.getItem('ink:document-root-preferences:/documents')).toBe(saved)
    expect(localStorage.getItem('ink:config-migrated-to-vault')).toBeNull()
  })

  it('persists explicit edits only to the selected directory', () => {
    const other = JSON.stringify({ zoom: 0.9 })
    localStorage.setItem('ink:document-root-preferences:/other', other)
    const { result, rerender } = renderHook(({ path }) => useDocumentRootPreferences(path), {
      initialProps: { path: '/documents' },
    })
    act(() => result.current.updateConfig('zoom', 1.1))
    expect(JSON.parse(localStorage.getItem('ink:document-root-preferences:/documents') ?? '{}')).toMatchObject({ zoom: 1.1 })
    expect(localStorage.getItem('ink:document-root-preferences:/other')).toBe(other)
    rerender({ path: '/other' })
    expect(result.current.config.zoom).toBe(0.9)
    act(() => result.current.updateConfig('zoom', 1.3))
    expect(JSON.parse(localStorage.getItem('ink:document-root-preferences:/other') ?? '{}')).toMatchObject({ zoom: 1.3 })
    expect(JSON.parse(localStorage.getItem('ink:document-root-preferences:/documents') ?? '{}')).toMatchObject({ zoom: 1.1 })
  })

  it('uses defaults for malformed directory preferences without overwriting storage', () => {
    localStorage.setItem('ink:document-root-preferences:/documents', '{invalid')
    const { result } = renderHook(() => useDocumentRootPreferences('/documents'))
    expect(result.current.config.zoom).toBeNull()
    expect(result.current.config.git_setup_preference).toBe('prompt')
    expect(localStorage.getItem('ink:document-root-preferences:/documents')).toBe('{invalid')
  })
})
