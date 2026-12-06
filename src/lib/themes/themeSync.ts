import { listen } from '@tauri-apps/api/event'
import { isTauri } from '../../mock-tauri/index'
import { applyCustomTheme, refreshThemes } from './themeRuntime'
import { THEME_CHANGED_EVENT, THEME_LIBRARY_KEY } from './themeStorage'

let activeUsers = 0
let stop: (() => void) | undefined

function watchThemes(): () => void {
  let disposed = false
  let unlisten: (() => void) | undefined
  const reload = () => { void refreshThemes() }
  const observer = new MutationObserver(applyCustomTheme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const storageChanged = (event: StorageEvent) => {
    if (event.key === THEME_LIBRARY_KEY || event.key === null) reload()
  }
  window.addEventListener('storage', storageChanged)
  if (isTauri()) {
    void listen(THEME_CHANGED_EVENT, reload).then(cleanup => {
      if (disposed) cleanup()
      else unlisten = cleanup
    }).catch(() => { /* Focus refresh remains available if native event registration fails. */ })
  }
  window.addEventListener('focus', reload)
  reload()
  return () => {
    disposed = true
    observer.disconnect()
    unlisten?.()
    window.removeEventListener('storage', storageChanged)
    window.removeEventListener('focus', reload)
  }
}

export function startThemeSync(): () => void {
  if (activeUsers++ === 0) stop = watchThemes()
  return () => {
    activeUsers -= 1
    if (activeUsers === 0) { stop?.(); stop = undefined }
  }
}
