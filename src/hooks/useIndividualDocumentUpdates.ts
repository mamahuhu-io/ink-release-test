import { useCallback, useLayoutEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { FileEntry } from '../types'
import { refreshIndividualDocuments } from '../utils/individualDocumentRefresh'
import { documentDirectory } from '../utils/documentDirectory'
import { filePathsMatch } from '../utils/filePathIdentity'
import { cacheDocumentContent } from './documentContentCache'
import type { Tab } from './useTabManagement'
import { useIndividualFileWatcher } from './useIndividualFileWatcher'

interface Options {
  files: readonly string[]
  tabs: Tab[]
  setTabs: Dispatch<SetStateAction<Tab[]>>
  hasUnsavedChanges: (path: string) => boolean
}

async function loadDocument(tab: Tab): Promise<Tab> {
  const path = tab.entry.path
  const request = { path, documentRootPath: documentDirectory(path) }
  const entry = await invoke<FileEntry>('read_file_entry', request)
  if (!entry) throw new Error('DOCUMENT_PATH_UNAVAILABLE')
  const content = entry.fileKind === 'binary' ? '' : await invoke<string>('read_document_source', request)
  await invoke('sync_document_asset_scope', { path })
  return { entry, content }
}

export function useIndividualDocumentUpdates(options: Options) {
  const latest = useRef(options)
  useLayoutEffect(() => { latest.current = options })
  const paths = useMemo(() => options.files.filter(path =>
    options.tabs.some(tab => filePathsMatch(tab.entry.path, path))), [options.files, options.tabs])
  const refresh = useCallback(async (changed: string[]) => {
    await refreshIndividualDocuments({
      paths: changed, getTabs: () => latest.current.tabs,
      hasUnsavedChanges: path => latest.current.hasUnsavedChanges(path), load: loadDocument,
      apply: (before, after) => {
        latest.current.setTabs(current => current.map(tab => {
          if (tab !== before || latest.current.hasUnsavedChanges(tab.entry.path)) return tab
          cacheDocumentContent(after.entry.path, after.content, after.entry)
          return after
        }))
      },
    })
  }, [])
  useIndividualFileWatcher(paths, refresh)
}
