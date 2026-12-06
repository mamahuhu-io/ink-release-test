import { isTauri } from '../mock-tauri/index'
import { translate, type AppLocale } from '../lib/i18n'

export async function pickDocument(locale: AppLocale): Promise<string | null> {
  const title = translate(locale, 'document.open')
  if (!isTauri()) return window.prompt(title)
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({ title, multiple: false, directory: false, filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'txt'] }] })
  return typeof selected === 'string' ? selected : null
}

export async function pickDocumentDestination(path: string, locale: AppLocale, context?: string): Promise<string | null> {
  const label = translate(locale, 'document.saveAs')
  const title = context ? `${label} ${context}` : label
  if (!isTauri()) return window.prompt(title, path)
  const { save } = await import('@tauri-apps/plugin-dialog')
  return save({ title, defaultPath: path, filters: [{ name: 'Markdown', extensions: ['md'] }] })
}
