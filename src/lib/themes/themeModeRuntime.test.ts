import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useEditorTheme } from '../../hooks/useTheme'
import { refreshThemes, applyCustomTheme, selectTheme } from './themeRuntime'

const data = vi.hoisted(() => ({ manifest: JSON.stringify({ schemaVersion: 2, contractVersion: 1, id: 'modes', name: 'Modes', fonts: [], variants: { light: { colors: {}, typography: { lists: { indentSize: 24 } } }, dark: { colors: {}, typography: { lists: { indentSize: 32 } } } } }) }))
vi.mock('./themeStorage', () => ({ THEME_CACHE_KEY: 'test-cache', loadThemeLibrary: async () => ({ selected: 'modes', documents: [data.manifest], rejected: 0 }), persistThemeSelection: vi.fn() }))
vi.mock('./themePackageStorage', () => ({ loadThemePackage: async () => ({ manifest: data.manifest, assets: {} }) }))
vi.mock('../telemetry', () => ({ trackEvent: vi.fn() }))

it('updates mode aliases without republishing the theme or remounting the editor hook', async () => {
  const { document } = globalThis
  const root = document.documentElement
  Object.defineProperty(document, 'fonts', { configurable: true, value: new Set() })
  root.setAttribute('data-theme', 'light')
  await refreshThemes()
  const { result } = renderHook(() => useEditorTheme())
  const before = result.current.cssVars
  expect(before['--lists-indent-size']).toContain('--theme-mode-lists-indent-size')
  expect(root.style.getPropertyValue('--theme-mode-lists-indent-size')).toBe('24px')
  root.setAttribute('data-theme', 'dark')
  applyCustomTheme()
  expect(root.style.getPropertyValue('--theme-mode-lists-indent-size')).toBe('32px')
  expect(result.current.cssVars).toBe(before)
  await act(() => selectTheme('default'))
  expect(root.style.getPropertyValue('--theme-mode-lists-indent-size')).toBe('')
  expect(result.current.cssVars['--lists-indent-size']).toBe('24px')
})
