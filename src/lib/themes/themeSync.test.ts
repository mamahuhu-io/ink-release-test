import { waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { startThemeSync } from './themeSync'
import { getThemeSnapshot, selectTheme } from './themeRuntime'
import { THEME_LIBRARY_KEY } from './themeStorage'
vi.mock('../../mock-tauri/index', () => ({ isTauri: () => false }))
vi.mock('../telemetry', () => ({ trackEvent: vi.fn() }))
beforeEach(() => { globalThis.localStorage.clear(); globalThis.document.documentElement.setAttribute('data-theme', 'light') })
it('updates colors when the resolved system appearance changes', async () => {
  const stop = startThemeSync()
  try {
    await waitFor(() => expect(getThemeSnapshot().loaded).toBe(true))
    await selectTheme('ink-paper')
    globalThis.document.documentElement.setAttribute('data-theme', 'dark')
    await waitFor(() => expect(globalThis.document.documentElement.style.getPropertyValue('--surface-editor')).toBe('#242320'))
    expect(getThemeSnapshot().selected.id).toBe('ink-paper')
  } finally { stop() }
})
it('applies selection changes from a second browser window', async () => {
  const stop = startThemeSync()
  try {
    await waitFor(() => expect(getThemeSnapshot().loaded).toBe(true))
    globalThis.localStorage.setItem(THEME_LIBRARY_KEY, JSON.stringify({ selected: 'ink-midnight', documents: [] }))
    globalThis.window.dispatchEvent(new globalThis.StorageEvent('storage', { key: THEME_LIBRARY_KEY }))
    await waitFor(() => expect(getThemeSnapshot().selected.id).toBe('ink-midnight'))
  } finally { stop() }
})
