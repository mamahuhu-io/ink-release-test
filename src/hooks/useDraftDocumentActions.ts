import { useLayoutEffect, useMemo, useRef } from 'react'
import type { useDocumentActions } from './useDocumentActions'
import type { DraftWorkspace } from './useDraftWorkspace'
import type { FileEntry } from '../types'
import { resolveEntry } from '../utils/wikilink'

type FileActions = Omit<ReturnType<typeof useDocumentActions>, 'activeTabPathRef'>

/** File operations receive real paths only; draft IDs never enter the file adapter. */
export function useDraftDocumentActions(files: FileActions, drafts: DraftWorkspace): FileActions {
  const latest = useRef({ files, drafts })
  useLayoutEffect(() => { latest.current = { files, drafts } }, [files, drafts])
  const adapters = useMemo(() => {
  const selectFile = async (action: (actions: FileActions) => Promise<void>) => {
    const { files, drafts } = latest.current
    try {
      await drafts.flush()
      drafts.select(null)
      await action(files)
    } catch (error) { drafts.report(error) }
  }
  const selectDocument = (entry: FileEntry) => {
    const { drafts } = latest.current
    const existing = drafts.documents.find(document => document.kind === 'file' && document.entry.path === entry.path)
    if (existing) return drafts.flush().then(() => drafts.select(existing.id)).catch(drafts.report)
    return selectFile(files => files.handleSelectDocument(entry))
  }
  return {
    handleSelectDocument: selectDocument,
    handleNavigateWikilink: async (target, sourceEntry) => {
      const { files, drafts } = latest.current
      if (drafts.active) {
        const entries = [...files.tabs.map(tab => tab.entry), ...drafts.documents.flatMap(document => document.kind === 'file' ? [document.entry] : [])]
        const existing = resolveEntry(entries, target, sourceEntry ?? undefined)
        if (existing) return selectDocument(existing)
      }
      try {
        await drafts.flush()
        await files.handleNavigateWikilink(target, sourceEntry)
      } catch (error) { drafts.report(error) }
    },
    handleSwitchTab: path => selectFile(files => files.handleSwitchTab(path)),
    handleReplaceActiveTab: entry => selectFile(files => files.handleReplaceActiveTab(entry)),
    handleCreateDocument: async (title, source) => {
      const { drafts } = latest.current
      try { await drafts.create(title, source); return true }
      catch (error) { drafts.report(error); return false }
    },
    handleCreateDocumentImmediate: options => {
      const { drafts } = latest.current
      if (options?.creationPath === 'folder_command_palette' || options?.creationPath === 'folder_context_menu') {
        void selectFile(async files => files.handleCreateDocumentImmediate(options))
      } else void drafts.create(undefined, options?.creationPath).catch(drafts.report)
    },
  } satisfies Pick<FileActions, 'handleSelectDocument' | 'handleNavigateWikilink' | 'handleSwitchTab' | 'handleReplaceActiveTab' | 'handleCreateDocument' | 'handleCreateDocumentImmediate'>
  }, [])
  return { ...files, ...adapters, activeTabPath: drafts.active ? null : files.activeTabPath }
}
