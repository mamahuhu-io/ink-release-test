import type { ResolvedThemeMode } from '../themeMode'

export interface DiagramTheme {
  key: string
  variables: Record<string, string>
}

const listeners = new Set<() => void>()

const colorRoles = {
  background: ['diagram-background', 'surface-editor'],
  surface: ['diagram-node-background'],
  surfaceAlt: ['diagram-surface-alt'],
  foreground: ['diagram-text', 'text-primary'],
  border: ['diagram-node-border', 'accent-blue'],
  line: ['diagram-line', 'text-muted'],
  muted: ['text-muted'],
  accent: ['accent-blue', 'diagram-node-border'],
}

const fallbackColors = {
  light: {
    background: '#ffffff',
    surface: '#eef3fb',
    surfaceAlt: '#e3ebf7',
    foreground: '#222222',
    border: '#5278b8',
    line: '#626d7e',
    muted: '#626d7e',
    accent: '#5278b8',
  },
  dark: {
    background: '#1e1e1e',
    surface: '#303a4b',
    surfaceAlt: '#263041',
    foreground: '#eeeeee',
    border: '#90b4ee',
    line: '#a6afbe',
    muted: '#a6afbe',
    accent: '#90b4ee',
  },
}

function resolveColor(colors: Record<string, string>, roles: string[], fallback: string): string {
  const values = new Map(Object.entries(colors))
  return roles.map(role => values.get(role)).find(color => color != null) ?? fallback
}

function palette(mode: ResolvedThemeMode, colors: Record<string, string>): DiagramTheme {
  const defaults = mode === 'dark' ? fallbackColors.dark : fallbackColors.light
  const variables = {
    '--pele-bg': resolveColor(colors, colorRoles.background, defaults.background),
    '--pele-surface': resolveColor(colors, colorRoles.surface, defaults.surface),
    '--pele-surface-alt': resolveColor(colors, colorRoles.surfaceAlt, defaults.surfaceAlt),
    '--pele-fg': resolveColor(colors, colorRoles.foreground, defaults.foreground),
    '--pele-border': resolveColor(colors, colorRoles.border, defaults.border),
    '--pele-line': resolveColor(colors, colorRoles.line, defaults.line),
    '--pele-muted': resolveColor(colors, colorRoles.muted, defaults.muted),
    '--pele-accent': resolveColor(colors, colorRoles.accent, defaults.accent),
    '--pele-font': 'ui-sans-serif, system-ui, sans-serif',
    '--pele-radius': '4px',
  }
  return { key: JSON.stringify(variables), variables }
}

let current = palette('light', {})

export function getDiagramTheme(): DiagramTheme { return current }

export function subscribeDiagramTheme(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function publishDiagramTheme(mode: ResolvedThemeMode, colors: Record<string, string>): void {
  const next = palette(mode, colors)
  if (next.key === current.key) return
  current = next
  listeners.forEach(listener => { listener() })
}
