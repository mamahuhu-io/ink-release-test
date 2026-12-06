import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorTheme } from '../../hooks/useTheme'
import { refreshThemes, selectTheme, getThemeSnapshot } from './themeRuntime'
import { THEME_LIBRARY_KEY } from './themeStorage'
vi.mock('../../mock-tauri/index', () => ({ isTauri: () => false }))
vi.mock('../telemetry', () => ({ trackEvent: vi.fn() }))

beforeEach(async () => {
  globalThis.localStorage.clear()
  globalThis.document.documentElement.setAttribute('data-theme', 'light')
  await refreshThemes()
})

describe('live theme application', () => {
  it('updates editor typography in place and clears overrides on reset', async () => {
    const { result } = renderHook(() => useEditorTheme())
    await act(() => selectTheme('ink-paper'))
    expect(result.current.cssVars['--editor-line-height']).toBe('1.8')
    expect(globalThis.document.documentElement.style.getPropertyValue('--surface-editor')).toBe('#faf8f3')
    await act(() => selectTheme('default'))
    expect(result.current.cssVars['--editor-line-height']).toBe('1.5')
    expect(globalThis.document.documentElement.style.getPropertyValue('--surface-editor')).toBe('')
  })
  it('reloads another window selection and recovers missing themes', async () => {
    globalThis.localStorage.setItem(THEME_LIBRARY_KEY, JSON.stringify({ selected: 'ink-midnight', documents: [] }))
    await refreshThemes()
    expect(getThemeSnapshot().selected.id).toBe('ink-midnight')
    globalThis.localStorage.setItem(THEME_LIBRARY_KEY, JSON.stringify({ selected: 'gone', documents: [] }))
    await refreshThemes()
    expect(getThemeSnapshot().selected.id).toBe('default')
    expect(getThemeSnapshot().rejected).toBe(1)
  })
  it('does not apply an unknown theme', async () => {
    await expect(selectTheme('missing')).rejects.toThrow()
    expect(getThemeSnapshot().selected.id).toBe('default')
  })
})
