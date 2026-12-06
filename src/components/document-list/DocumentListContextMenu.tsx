import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { AppLocale } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import type { FileEntry } from '../../types'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import { DocumentListContextMenuNode, DocumentListRenameDialog } from './DocumentListContextMenuView'

export type DocumentListContextMenuState = {
  x: number
  y: number
  entry: FileEntry
}

interface DocumentListContextMenuParams {
  locale?: AppLocale
  onOpenInNewWindow?: (entry: FileEntry) => void
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  onDeletePaths?: (paths: string[]) => void
  onExportPdf?: (entry: FileEntry) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  canCopyGitUrl?: (entry: FileEntry) => boolean
  onCopyGitUrl?: (entry: FileEntry) => void
}

function hasDocumentListContextActions(options: DocumentListContextMenuParams & { entry: FileEntry }) {
  const {
    entry,
    onOpenInNewWindow,
    onRenameFilename,
    onDeletePaths,
    onExportPdf,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
  } = options
  return [
    onOpenInNewWindow,
    onRenameFilename && isMarkdownEntry(entry),
    onExportPdf && isMarkdownEntry(entry),
    onDeletePaths,
    onRevealFile,
    onCopyFilePath,
    onCopyGitUrl && canCopyGitUrl?.(entry),
  ].some(Boolean)
}

export function useDocumentListContextMenu(options: DocumentListContextMenuParams) {
  const {
    locale = 'en',
    onOpenInNewWindow,
    onRenameFilename,
    onDeletePaths,
    onExportPdf,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
  } = options
  const [ctxMenu, setCtxMenu] = useState<DocumentListContextMenuState | null>(null)
  const [renameEntry, setRenameEntry] = useState<FileEntry | null>(null)
  const ctxMenuRef = useRef<HTMLDivElement>(null)
  const closeContextMenu = useCallback(() => {
    setCtxMenu(null)
  }, [])
  const closeRenameDialog = useCallback(() => {
    setRenameEntry(null)
  }, [])
  const requestRename = useCallback((entry: FileEntry) => {
    setRenameEntry(entry)
  }, [])
  const submitRename = useCallback(
    (newFilenameStem: string) => {
    if (!renameEntry) return
    onRenameFilename?.(renameEntry.path, newFilenameStem)
    setRenameEntry(null)
    },
    [onRenameFilename, renameEntry],
  )

  useEffect(() => {
    if (!ctxMenu) return

    const handleOutsideClick = (event: MouseEvent) => {
      if (ctxMenuRef.current && !ctxMenuRef.current.contains(event.target as Node)) closeContextMenu()
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeContextMenu()
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [ctxMenu, closeContextMenu])

  const handleDocumentContextMenu = useCallback(
    (entry: FileEntry, event: ReactMouseEvent) => {
      if (
        !hasDocumentListContextActions({
      entry,
      onOpenInNewWindow,
      onRenameFilename,
      onDeletePaths,
      onExportPdf,
      onRevealFile,
      onCopyFilePath,
      canCopyGitUrl,
      onCopyGitUrl,
        })
      )
        return
    event.preventDefault()
    event.stopPropagation()
    trackEvent('note_item_context_menu_opened')
    setCtxMenu({ x: event.clientX, y: event.clientY, entry })
    },
    [
    onCopyFilePath,
    canCopyGitUrl,
    onDeletePaths,
    onExportPdf,
    onRenameFilename,
    onOpenInNewWindow,
    onCopyGitUrl,
    onRevealFile,
    ],
  )

  const contextMenuNode = (
    <>
      <DocumentListContextMenuNode
        ctxMenu={ctxMenu}
        ctxMenuRef={ctxMenuRef}
        locale={locale}
        onOpenInNewWindow={onOpenInNewWindow}
        onRequestRename={onRenameFilename ? requestRename : undefined}
        onDeletePaths={onDeletePaths}
        onExportPdf={onExportPdf}
        onRevealFile={onRevealFile}
        onCopyFilePath={onCopyFilePath}
        canCopyGitUrl={canCopyGitUrl}
        onCopyGitUrl={onCopyGitUrl}
        onClose={closeContextMenu}
      />
      <DocumentListRenameDialog entry={renameEntry} locale={locale} onClose={closeRenameDialog} onRename={submitRename} />
    </>
  )

  return {
    handleDocumentContextMenu,
    contextMenuNode,
  }
}
