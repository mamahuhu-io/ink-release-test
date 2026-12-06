import { useCallback, useEffect } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { translate, type AppLocale } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import type { RecentFolder } from '../models/documentRoots'
import { pickFolder } from '../utils/folderPicker'
import { useFolderRegistryState, type FolderRegistryState } from './useFolderRegistryState'

interface Options {
  onSwitch: () => void
  onToast: (message: string) => void
  locale: AppLocale
}

interface RegistrationOptions {
  select?: boolean
  verifyAvailability?: boolean
}

function call<T>(command: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(command, args) : mockInvoke<T>(command, args)
}

function folderLabel(path: string) {
  return path.replace(/\\/gu, '/').split('/').filter(Boolean).pop() || path
}

function register(current: FolderRegistryState, path: string, label: string, select: boolean) {
  const existing = current.folders.find(folder => folder.path === path)
  const folders = existing ? current.folders : [...current.folders, { path, label }]
  return { folders, selectedRoot: select ? path : current.selectedRoot }
}

function updateIdentity(folder: RecentFolder, patch: Partial<RecentFolder>): RecentFolder {
  return {
    ...folder,
    label: patch.label ?? folder.label,
    shortLabel: patch.shortLabel === undefined ? folder.shortLabel : patch.shortLabel,
    icon: patch.icon === undefined ? folder.icon : patch.icon,
    color: patch.color === undefined ? folder.color : patch.color,
  }
}

function reorder(current: FolderRegistryState, paths: string[]): FolderRegistryState {
  if (paths.length !== current.folders.length || new Set(paths).size !== paths.length) return current
  const entries = new Map(current.folders.map(folder => [folder.path, folder]))
  const folders = paths.flatMap(path => entries.get(path) ?? [])
  return folders.length === paths.length ? { ...current, folders } : current
}

function useFolderPresentationActions(state: ReturnType<typeof useFolderRegistryState>, report: (error: unknown) => void) {
  const { update } = state
  const reorderFolders = useCallback((paths: string[]) => {
    let changed = false
    return update(current => {
      const next = reorder(current, paths)
      changed = next !== current
      return next
    }).then(() => {
      if (changed) trackEvent('recent_folders_reordered', { folder_count: paths.length })
    }).catch(report)
  }, [report, update])
  const updateFolderIdentity = useCallback((path: string, patch: Partial<RecentFolder>) => {
    return update(current => ({
      ...current,
      folders: current.folders.map(folder => folder.path === path ? updateIdentity(folder, patch) : folder),
    })).catch(report)
  }, [report, update])
  return { reorderFolders, updateFolderIdentity }
}

function useFolderOpeningActions(registerFolder: (path: string, label: string, options?: RegistrationOptions) => Promise<void>, locale: AppLocale) {
  const openFolder = useCallback(async () => {
    const path = await pickFolder(translate(locale, 'document.openFolder'))
    if (path) await registerFolder(path, folderLabel(path))
  }, [locale, registerFolder])
  const createFolder = useCallback(async () => {
    const targetPath = await pickFolder(translate(locale, 'document.createFolder'))
    if (!targetPath) return
    const path = await call<string>('create_document_folder', { targetPath })
    await registerFolder(path, folderLabel(path))
  }, [locale, registerFolder])
  return { openFolder, createFolder }
}

/** Recent folders are history; only an explicit selection opens a document root. */
export function useFolderRegistry({ onSwitch, onToast, locale }: Options) {
  const report = useCallback((error: unknown) => {
    onToast(translate(locale, 'document.error.folderOperation', { error: error instanceof Error ? error.message : String(error) }))
  }, [locale, onToast])
  const state = useFolderRegistryState(onSwitch, report)
  const { update, loaded, selectedRoot } = state
  const registerFolder = useCallback(async (path: string, label: string, options: RegistrationOptions = {}) => {
    await update(async current => {
      if (!path.trim() || (options.verifyAvailability !== false && !await call<boolean>('check_document_root_exists', { path }))) {
        throw new Error(translate(locale, 'fileActions.error.pathMissing', { path }))
      }
      return register(current, path, label, options.select !== false)
    })
    if (options.select !== false) trackEvent('document_root_selected')
  }, [locale, update])
  const selectFolder = useCallback((path: string) => registerFolder(path, folderLabel(path)), [registerFolder])
  const removeFolder = useCallback((path: string) => update(current => ({
    folders: current.folders.filter(folder => folder.path !== path),
    selectedRoot: current.selectedRoot === path ? null : current.selectedRoot,
  })), [update])
  useEffect(() => {
    if (!loaded) return
    void call('sync_document_root_mcp_bridge', { documentRootPath: selectedRoot }).catch(error => console.warn('Failed to sync document root:', error))
  }, [loaded, selectedRoot])
  const opening = useFolderOpeningActions(registerFolder, locale)
  const presentation = useFolderPresentationActions(state, report)
  return {
    recentFolders: state.recentFolders, selectedRoot, loaded,
    registerFolder, selectFolder, removeFolder,
    refreshFolders: state.refreshFolders,
    ...opening, ...presentation,
  }
}
