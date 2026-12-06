import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAppStorageItem } from './appStorage'
import { readStoredThemeMode } from '../lib/themeMode'
import { parseInkDeepLink } from '../utils/deepLinks'

afterEach(() => vi.unstubAllGlobals())

describe('new Ink installation', () => {
  it('does not inherit another application’s theme or zoom', () => {
    const values = new Map([
      ['tolaria-theme', 'dark'], ['laputa-theme', 'dark'],
      ['tolaria:zoom-level', '150'], ['laputa:zoom-level', '125'],
    ])
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: vi.fn(),
    }
    vi.stubGlobal('localStorage', storage)
    expect(getAppStorageItem('zoom')).toBeNull()
    expect(readStoredThemeMode(storage)).toBeNull()
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('opens Ink links and rejects links owned by another application', () => {
    expect(parseInkDeepLink({ rawUrl: 'ink://work/hello.md' }).ok).toBe(true)
    expect(parseInkDeepLink({ rawUrl: 'tolaria://work/hello.md' })).toEqual({
      ok: false, error: 'invalid_scheme',
    })
  })
})
