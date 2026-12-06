export const APP_STORAGE_KEYS = {
  theme: 'ink:theme',
  zoom: 'ink:zoom-level',
  viewMode: 'ink:view-mode',
  tagColors: 'ink:tag-color-overrides',
  statusColors: 'ink:status-color-overrides',
  propertyModes: 'ink:display-mode-overrides',
  sortPreferences: 'ink:sort-preferences',
  sidebarCollapsed: 'ink:sidebar-collapsed',
  rightPanelCollapsed: 'ink:right-panel-collapsed',
  lastActiveDocumentPath: "ink:last-active-document-path",
  layoutPanels: 'ink:layout-panels',
  welcomeDismissed: 'ink:welcome-dismissed',
} as const

export function getAppStorageItem(key: keyof typeof APP_STORAGE_KEYS): string | null {
  try {
    return localStorage.getItem(APP_STORAGE_KEYS[key])
  } catch {
    return null
  }
}
