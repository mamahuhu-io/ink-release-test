import { parseTheme, type InkTheme } from './themeSchema'

export const BUILTIN_THEMES: InkTheme[] = [
  { schemaVersion: 1, id: 'default', name: 'Ink', variants: {}, typography: {}, source: 'builtin' },
  parseTheme(JSON.stringify({
    schemaVersion: 1, id: 'ink-paper', name: 'Paper',
    variants: {
      light: { colors: { 'surface-app': '#faf8f3', 'surface-editor': '#faf8f3', 'surface-sidebar': '#f0ece3', 'surface-panel': '#faf8f3', 'text-primary': '#36332e', 'text-heading': '#302a22', 'accent-blue': '#8b5c2a', 'border-default': '#e5dfd3' } },
      dark: { colors: { 'surface-app': '#242320', 'surface-editor': '#242320', 'surface-sidebar': '#1e1d1a', 'surface-panel': '#242320', 'text-primary': '#e7e2d9', 'text-heading': '#f2ece0', 'accent-blue': '#d8b078', 'border-default': '#403d36' } },
    },
    editor: { fontFamily: 'Georgia, "Noto Serif CJK SC", "Songti SC", serif', fontSize: 16, lineHeight: 1.8, maxWidth: 800 },
  }), 'builtin'),
  parseTheme(JSON.stringify({
    schemaVersion: 1, id: 'ink-midnight', name: 'Slate',
    variants: {
      light: { colors: { 'surface-app': '#f5f7fc', 'surface-editor': '#f5f7fc', 'surface-sidebar': '#eaf0f8', 'surface-panel': '#f5f7fc', 'text-primary': '#27354a', 'text-heading': '#172942', 'accent-blue': '#4868ca' } },
      dark: { colors: { 'surface-app': '#182033', 'surface-editor': '#182033', 'surface-sidebar': '#131b2b', 'surface-panel': '#182033', 'text-primary': '#d5deed', 'text-heading': '#e9f0fb', 'accent-blue': '#98b4ff', 'border-default': '#303d55' } },
    },
    editor: { fontSize: 15, lineHeight: 1.65 },
  }), 'builtin'),
]
