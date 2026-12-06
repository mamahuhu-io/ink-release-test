import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../../mock-tauri/index'
import { parseTheme } from './themeSchema'
import type { ThemeLibraryData } from './themeLibrary'

export const THEME_LIBRARY_KEY = 'ink:theme-library'
export const THEME_CACHE_KEY = 'ink:theme-cache'
export const THEME_CHANGED_EVENT = 'ink:theme-library-changed'

function isDocumentList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function browserLibrary(): ThemeLibraryData {
  const text = localStorage.getItem(THEME_LIBRARY_KEY)
  if (!text) return { selected: 'default', documents: [], rejected: 0 }
  const value: unknown = JSON.parse(text)
  if (!value || typeof value !== 'object' || !('selected' in value) || !('documents' in value)) throw new Error('Invalid library')
  if (typeof value.selected !== 'string' || !isDocumentList(value.documents)) throw new Error('Invalid library')
  return { selected: value.selected, documents: value.documents, rejected: 0 }
}

export async function loadThemeLibrary(): Promise<ThemeLibraryData> {
  return isTauri() ? invoke<ThemeLibraryData>('get_theme_library') : browserLibrary()
}

export async function persistThemeSelection(id: string): Promise<void> {
  if (isTauri()) return invoke('select_theme', { id })
  let library: ThemeLibraryData
  try { library = browserLibrary() } catch (error) {
    if (id !== 'default') throw error
    library = { selected: 'default', documents: [], rejected: 0 }
  }
  localStorage.setItem(THEME_LIBRARY_KEY, JSON.stringify({ ...library, selected: id }))
}

export async function persistThemeImport(content: string, replace = false): Promise<void> {
  const theme = parseTheme(content)
  if (isTauri()) {
    if (theme.package) return
    return invoke('install_theme', { id: theme.id, content })
  }
  const library = browserLibrary()
  const duplicate = library.documents.some(text => {
    try { return parseTheme(text).id === theme.id } catch { return false }
  })
  if (duplicate && !replace) throw new Error('Duplicate theme')
  const documents = library.documents.filter(text => {
    try { return parseTheme(text).id !== theme.id } catch { return true }
  })
  localStorage.setItem(THEME_LIBRARY_KEY, JSON.stringify({ ...library, documents: [...documents, content] }))
}
