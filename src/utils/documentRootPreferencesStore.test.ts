import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRootPreferences } from '../types'
import {
  bindDocumentRootPreferencesStore,
  getDocumentRootPreferences,
  resetDocumentRootPreferencesStore,
  updateDocumentRootPreferencesField,
} from './documentRootPreferencesStore'

function documentRootPreferences(overrides: Partial<DocumentRootPreferences> = {}): DocumentRootPreferences {
  return {
    zoom: null,
    view_mode: null,
    editor_mode: null,
    document_layout: null,
    tag_colors: null,
    status_colors: null,
    property_display_modes: null,
    allNotes: null,
    ...overrides,
  }
}

describe('documentRootPreferencesStore', () => {
  beforeEach(() => {
    resetDocumentRootPreferencesStore()
  })

  it('normalizes missing, null, and unknown AI agent permission modes to safe', () => {
    bindDocumentRootPreferencesStore(documentRootPreferences(), vi.fn())
    expect(getDocumentRootPreferences().ai_agent_permission_mode).toBe('safe')

    bindDocumentRootPreferencesStore(documentRootPreferences({ ai_agent_permission_mode: null }), vi.fn())
    expect(getDocumentRootPreferences().ai_agent_permission_mode).toBe('safe')

    bindDocumentRootPreferencesStore({
      ...documentRootPreferences(),
      ai_agent_permission_mode: 'danger' as DocumentRootPreferences['ai_agent_permission_mode'],
    }, vi.fn())
    expect(getDocumentRootPreferences().ai_agent_permission_mode).toBe('safe')
  })

  it('persists normalized AI agent permission mode updates', () => {
    const save = vi.fn()
    bindDocumentRootPreferencesStore(documentRootPreferences(), save)

    updateDocumentRootPreferencesField('ai_agent_permission_mode', 'power_user')
    expect(getDocumentRootPreferences().ai_agent_permission_mode).toBe('power_user')
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
      ai_agent_permission_mode: 'power_user',
    }))

    updateDocumentRootPreferencesField('ai_agent_permission_mode', null)
    expect(getDocumentRootPreferences().ai_agent_permission_mode).toBe('safe')
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
      ai_agent_permission_mode: 'safe',
    }))
  })
})

it('does not persist retired inbox preferences when editing current columns', () => {
  const save = vi.fn()
  const stored = { ...documentRootPreferences(), inbox: { explicitOrganization: true } }
  bindDocumentRootPreferencesStore(stored, save)
  updateDocumentRootPreferencesField('allNotes', { documentListProperties: ['status'] })
  expect(save).toHaveBeenCalled()
  expect(save.mock.lastCall?.[0]).not.toHaveProperty('inbox')
  expect(getDocumentRootPreferences().allNotes?.documentListProperties).toEqual(['status'])
})
