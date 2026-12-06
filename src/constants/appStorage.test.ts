import { LEGACY_APP_STORAGE_KEYS } from '../test/legacyAppStorage'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_STORAGE_KEYS, getAppStorageItem } from './appStorage'

describe('Ink app storage', () => {
  let store: Record<string, string>

  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => store[key] ?? null),
      setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    })
  })

  it('reads only Ink values without modifying other application storage', () => {
    store[LEGACY_APP_STORAGE_KEYS.theme] = 'dark'
    store[LEGACY_APP_STORAGE_KEYS.zoom] = '125'
    store[APP_STORAGE_KEYS.zoom] = '100'


    expect(getAppStorageItem('theme')).toBeNull()
    expect(store[APP_STORAGE_KEYS.zoom]).toBe('100')
  })

  it('ignores legacy values when the Ink key is absent', () => {
    store[LEGACY_APP_STORAGE_KEYS.viewMode] = 'editor-list'

    expect(getAppStorageItem('viewMode')).toBeNull()
  })

  it('returns safely when localStorage is restricted', () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => { throw new Error('SecurityError') }),
      setItem: vi.fn(() => { throw new Error('SecurityError') }),
    })

    expect(getAppStorageItem('theme')).toBeNull()
  })
})
