import { publishDiagramTheme } from './diagramTheme'
import { useSyncExternalStore } from 'react'
import { BUILTIN_THEMES } from './builtinThemes'
import { resolveThemeLibrary, type ThemeSnapshot } from './themeLibrary'
import { loadThemeLibrary, persistThemeImport, persistThemeSelection, THEME_CACHE_KEY } from './themeStorage'
import { themeVariables, parseTheme } from './themeSchema'
import colorTokens from './colorTokens.json'
import { trackEvent } from '../telemetry'
import { activatePreparedTheme, applyPackageMode, prepareTheme } from './themePackageRuntime'
import { loadThemePackage, restoreThemePackage, saveThemePackage } from './themePackageStorage'
import type { ThemePackageData } from './themePackageSchema'

let snapshot: ThemeSnapshot = { themes: BUILTIN_THEMES, selected: BUILTIN_THEMES[0], rejected: 0, loaded: false, error: false }
const listeners = new Set<() => void>()
let appliedKeys: string[] = []
let loadRevision = 0

export function getThemeSnapshot(): ThemeSnapshot { return snapshot }
export function subscribeThemes(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useCustomTheme(): ThemeSnapshot {
  return useSyncExternalStore(subscribeThemes, getThemeSnapshot, getThemeSnapshot)
}

function cacheTheme(): void {
  const { selected } = snapshot
  try {
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({ schemaVersion: 1, light: selected.variants.light?.colors ?? {}, dark: selected.variants.dark?.colors ?? {} }))
  } catch { /* Disk-backed preferences remain authoritative when browser storage is unavailable. */ }
}

function applyModeTypography(root: HTMLElement, mode: 'light' | 'dark', variables: Record<string, string>): void {
  const typography = mode === 'dark' ? snapshot.selected.modeTypography?.dark : snapshot.selected.modeTypography?.light
  for (const [key, value] of Object.entries(typography ?? {})) {
    const alias = key.replace('--', '--theme-mode-')
    Object.assign(variables, { [alias]: value })
    root.style.setProperty(alias, value)
  }
}

export function applyCustomTheme(): void {
  const root = document.documentElement
  const mode = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  for (const key of new Set([...appliedKeys, ...colorTokens.map(token => `--${token}`)])) root.style.removeProperty(key)
  const variables = themeVariables(snapshot.selected, mode)
  for (const [key, value] of Object.entries(variables)) root.style.setProperty(key, value)
  applyModeTypography(root, mode, variables)
  appliedKeys = Object.keys(variables)
  root.setAttribute('data-ink-theme', snapshot.selected.id)
  applyPackageMode(mode)
  const variant = mode === 'dark' ? snapshot.selected.variants.dark : snapshot.selected.variants.light
  publishDiagramTheme(mode, variant?.colors ?? {})
  cacheTheme()
}

function publish(next: ThemeSnapshot): void {
  snapshot = next
  applyCustomTheme()
  listeners.forEach(listener => listener())
}

export async function refreshThemes(): Promise<void> {
  const revision = ++loadRevision
  try {
    const library = await loadThemeLibrary()
    const resolved = resolveThemeLibrary(library)
    const prepared = await prepareTheme(resolved.selected)
    if (revision === loadRevision) {
      activatePreparedTheme(prepared)
      publish({ ...resolved, selected: prepared.theme, loaded: true, error: false })
    }
  } catch (error) {
    if (revision === loadRevision) publish({ ...snapshot, loaded: true, error: true, errorDetail: String(error).slice(0, 600) })
  }
}

export async function selectTheme(id: string): Promise<void> {
  const selected = snapshot.themes.find(theme => theme.id === id)
  if (!selected) throw new Error('Unknown theme')
  const revision = ++loadRevision
  const prepared = await prepareTheme(selected)
  if (revision !== loadRevision) return
  await persistThemeSelection(id)
  if (revision !== loadRevision) return
  activatePreparedTheme(prepared)
  publish({ ...snapshot, selected: prepared.theme, error: false, errorDetail: undefined })
  trackEvent('custom_theme_selected', { source: selected.source })
}

export async function importTheme(content: string): Promise<void> {
  const theme = parseTheme(content)
  if (theme.package) throw new Error('Import this theme as a folder')
  if (snapshot.themes.some(item => item.id === theme.id)) throw new Error('Duplicate theme')
  await persistThemeImport(content)
  await refreshThemes()
  await selectTheme(theme.id)
  trackEvent('custom_theme_imported', { outcome: 'success' })
}

export async function importThemePackage(data: ThemePackageData, replace = false): Promise<void> {
  const theme = parseTheme(data.manifest)
  if (!theme.package) throw new Error('Expected a theme folder')
  if (!replace && snapshot.themes.some(item => item.id === theme.id)) throw new Error('Duplicate theme')
  if (replace && snapshot.themes.some(item => item.id === theme.id && !item.package)) throw new Error('Cannot replace a legacy theme with a folder')
  await prepareTheme(theme, data)
  const previous = replace ? await loadThemePackage(theme.id) : undefined
  await saveThemePackage(theme.id, data, replace)
  try { await persistThemeImport(data.manifest, replace) }
  catch (error) { await restoreThemePackage(theme.id, previous); throw error }
  await refreshThemes()
  await selectTheme(theme.id)
  trackEvent('custom_theme_imported', { outcome: 'success', format: 'package', font_count: theme.package.fonts.length })
}
