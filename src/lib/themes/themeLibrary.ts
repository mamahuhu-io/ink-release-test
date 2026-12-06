import { BUILTIN_THEMES } from './builtinThemes'
import { parseTheme, type InkTheme } from './themeSchema'

export interface ThemeLibraryData {
  selected: string
  documents: string[]
  rejected: number
}

export function resolveThemeLibrary(data: ThemeLibraryData) {
  const themes = [...BUILTIN_THEMES]
  const seen = new Set(themes.map(theme => theme.id))
  let rejected = data.rejected
  for (const document of data.documents) {
    try {
      const theme = parseTheme(document)
      if (seen.has(theme.id)) throw new Error('Duplicate theme')
      seen.add(theme.id)
      themes.push(theme)
    } catch {
      rejected += 1
    }
  }
  const selected = themes.find(theme => theme.id === data.selected) ?? BUILTIN_THEMES[0]
  if (selected.id !== data.selected) rejected += 1
  return { themes, selected, rejected }
}

export interface ThemeSnapshot {
  themes: InkTheme[]
  selected: InkTheme
  rejected: number
  loaded: boolean
  error: boolean
  errorDetail?: string
}
