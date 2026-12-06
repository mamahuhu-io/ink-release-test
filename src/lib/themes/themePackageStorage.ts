import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '../../mock-tauri/index'
import { themeObject, type ThemePackageData } from './themePackageSchema'

function packageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ink-theme-packages', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore('packages') }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Theme storage unavailable'))
  })
}

async function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await packageDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('packages', mode)
    const request = operation(transaction.objectStore('packages'))
    transaction.oncomplete = () => { database.close(); resolve(request.result) }
    transaction.onabort = () => { database.close(); reject(new Error('Theme storage failed')) }
    transaction.onerror = () => { database.close(); reject(new Error('Theme storage failed')) }
  })
}

export async function loadThemePackage(id: string): Promise<ThemePackageData> {
  if (isTauri()) return invoke('read_installed_theme_package', { id })
  const result = themeObject(await transact('readonly', store => store.get(id)))
  if (typeof result.manifest !== 'string') throw new Error('Invalid theme package')
  const assets = themeObject(result.assets)
  if (Object.values(assets).some(value => typeof value !== 'string')) throw new Error('Invalid theme assets')
  return { manifest: result.manifest, assets: assets as Record<string, string> }
}

export async function saveThemePackage(id: string, data: ThemePackageData, replace: boolean): Promise<void> {
  if (isTauri()) return invoke('install_theme_package', { data, replace })
  if (!replace) { await transact('readwrite', store => store.add(data, id)); return }
  const database = await packageDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('packages', 'readwrite')
    const store = transaction.objectStore('packages')
    const previous = store.get(id)
    previous.onsuccess = () => {
      if (previous.result) store.put(previous.result, `backup:${id}`)
      store.put(data, id)
    }
    transaction.oncomplete = () => { database.close(); resolve() }
    transaction.onabort = () => { database.close(); reject(new Error('Theme storage failed')) }
  })
}

export async function restoreThemePackage(id: string, previous: ThemePackageData | undefined): Promise<void> {
  if (isTauri()) return
  if (previous) await transact('readwrite', store => store.put(previous, id))
  else await transact('readwrite', store => store.delete(id))
}

async function encodeFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  return btoa(binary)
}

async function collectAssets(entries: File[], manifest: File, names: Set<string>): Promise<Record<string, string>> {
  const root = manifest.webkitRelativePath.split('/')[0]
  const assets: Record<string, string> = {}
  let total = manifest.size
  for (const name of names) {
    const file = entries.find(entry => entry.webkitRelativePath === `${root}/${name}`)
    if (!file || file.size > 30 * 1024 * 1024) throw new Error('Theme resource missing or too large')
    total += file.size
    if (total > 100 * 1024 * 1024) throw new Error('Theme package too large')
    assets[name] = await encodeFile(file)
  }
  return assets
}

export async function readThemeDirectory(files: FileList): Promise<ThemePackageData> {
  const entries = Array.from(files)
  const manifest = entries.find(file => file.webkitRelativePath.split('/').length === 2 && file.name === 'theme.json')
  if (!manifest || manifest.size > 131072) throw new Error('theme.json missing or too large')
  const { parseTheme } = await import('./themeSchema')
  const text = await manifest.text()
  const theme = parseTheme(text)
  if (!theme.package) throw new Error('Expected a version 2 theme')
  const names = new Set([...Object.values(theme.package.styles), ...theme.package.fonts.map(font => font.src)])
  const assets = await collectAssets(entries, manifest, names)
  return { manifest: text, assets }
}
