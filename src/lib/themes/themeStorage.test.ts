import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadThemeLibrary, persistThemeImport, persistThemeSelection, THEME_LIBRARY_KEY } from './themeStorage'
vi.mock('../../mock-tauri/index', () => ({ isTauri: () => false }))
beforeEach(() => globalThis.localStorage.clear())
const content = JSON.stringify({ schemaVersion: 1, id: 'paper', name: 'Paper', variants: { light: { colors: {} } } })
it('stores imported themes independently of selection and refuses replacement', async () => {
  await persistThemeImport(content)
  await persistThemeSelection('paper')
  expect((await loadThemeLibrary()).selected).toBe('paper')
  await expect(persistThemeImport(content)).rejects.toThrow('Duplicate')
  expect((await loadThemeLibrary()).documents).toEqual([content])
})
describe('corrupt preference recovery', () => {
  it('allows reset when browser preference storage is malformed', async () => {
    globalThis.localStorage.setItem(THEME_LIBRARY_KEY, '{broken')
    await persistThemeSelection('default')
    expect((await loadThemeLibrary()).selected).toBe('default')
  })
})
