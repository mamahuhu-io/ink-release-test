import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { FileText, Plus, X } from '@phosphor-icons/react'
import { Button } from './ui/button'
import { translate, type AppLocale } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import type { Tab } from '../hooks/useTabManagement'
import { useDragRegion } from '../hooks/useDragRegion'
import { DocumentActionSlot } from './document-chrome/DocumentChrome'
import { DocumentTabMenu, type DocumentTabFileActions } from './document-chrome/DocumentTabMenu'
import { documentTabDirectory } from './document-chrome/documentTabLabels'
import { DocumentListRenameDialog } from './document-list/DocumentListContextMenuView'
import type { DocumentStatus, FileEntry } from '../types'
import './DocumentTabs.css'
import type { OpenDocument } from '../models/openDocument'
import { DraftTabItem } from './DraftTabItem'

interface DocumentTabsProps extends DocumentTabFileActions {
  tabs: Tab[]
  activePath: string | null
  onSelect: (path: string) => void | Promise<void>
  onClose: (path: string) => void | Promise<void>
  onReorder: (paths: string[]) => void
  onCreate: () => void
  getStatus: (path: string) => DocumentStatus
  locale: AppLocale
  drafts?: OpenDocument[]
  activeDraftId?: string | null
  onSelectDraft?: (id: string) => void
  onCloseDraft?: (id: string) => void
}

function isConsumedKeyboardEvent(event: KeyboardEvent): boolean {
  return event.defaultPrevented || event.isComposing
}

function isCloseShortcut(event: KeyboardEvent): boolean {
  return (event.metaKey || event.ctrlKey) && event.code === 'KeyW' && !event.shiftKey
}

function tabAppearance(status: DocumentStatus, active: boolean, locale: AppLocale) {
  const dirty = status === 'unsaved' || status === 'pendingSave'
  return {
    dirty,
    active,
    description: dirty ? translate(locale, 'document.unsaved') : undefined,
    tabIndex: active ? 0 : -1,
  }
}

export function DocumentTabs(options: DocumentTabsProps) {
  const { tabs, activePath, onSelect, onClose, onReorder, onCreate, getStatus, locale, onRenameFilename, onRevealFile, onCopyFilePath } = options
  const [renaming, setRenaming] = useState<FileEntry | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const { onMouseDown } = useDragRegion<HTMLDivElement>()
  const [draggedPath, setDraggedPath] = useState<string | null>(null)
  const drafts = options.drafts ?? []
  const activeKey = options.activeDraftId ?? activePath
  const total = tabs.length + drafts.length
  const selectAt = (index: number) => {
    const file = tabs.at(index)
    if (file) void onSelect(file.entry.path)
    else { const draft = drafts.at(index - tabs.length); if (draft) options.onSelectDraft?.(draft.id) }
  }
  const closeKey = (key: string) => {
    if (drafts.some(draft => draft.id === key)) options.onCloseDraft?.(key)
    else void onClose(key)
  }
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isConsumedKeyboardEvent(event) || !activeKey || !total) return
    const closeRequested = isCloseShortcut(event)
    const cycleRequested = event.ctrlKey && event.code === 'Tab'
    if (!closeRequested && !cycleRequested) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (closeRequested) { closeKey(activeKey); return }
    const current = [...tabs.map(tab => tab.entry.path), ...drafts.map(draft => draft.id)].indexOf(activeKey)
    const next = (current + (event.shiftKey ? -1 : 1) + total) % total
    selectAt(next)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcut(event)
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [])

  useEffect(() => {
    if (!activeKey) return
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [activeKey])

  const select = (path: string) => {
    trackEvent('document_tab_selected')
    void onSelect(path)
  }
  const close = (path: string) => {
    trackEvent('document_tab_close_requested')
    void onClose(path)
  }

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number, path: string) => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (delta) {
      event.preventDefault()
      const nextIndex = (index + delta + total) % total
      selectAt(nextIndex)
      listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]').item(nextIndex)?.focus()
    }
    if (event.key === 'Delete') { event.preventDefault(); closeKey(path) }
  }

  return (
    <div role="toolbar" className="document-tabs" ref={listRef} onMouseDown={onMouseDown}>
      <div role="tablist" className="document-tabs__list">
        {tabs.map((tab, index) => {
          const path = tab.entry.path
          const appearance = tabAppearance(getStatus(path), path === activePath, locale)
          const directory = documentTabDirectory(tab, tabs)
          return (
            <DocumentTabMenu key={path} entry={tab.entry} locale={locale} onClose={() => close(path)}
              onRequestRename={onRenameFilename ? () => setRenaming(tab.entry) : undefined} onRevealFile={onRevealFile} onCopyFilePath={onCopyFilePath}>
            <fieldset aria-label={tab.entry.filename} className="document-tabs__item m-0 border-0 p-0" key={path} data-active={appearance.active} draggable data-no-drag
              onDragStart={event => {
                event.dataTransfer.setData('text/plain', path)
                event.dataTransfer.effectAllowed = 'move'
                setDraggedPath(path)
              }} onDragEnd={() => setDraggedPath(null)}
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault()
                if (!draggedPath || draggedPath === path) return
                const paths = tabs.map(item => item.entry.path).filter(item => item !== draggedPath)
                paths.splice(paths.indexOf(path), 0, draggedPath)
                onReorder(paths)
                setDraggedPath(null)
              }}>
              <Button variant="ghost" role="tab" aria-selected={appearance.active}
                aria-description={appearance.description}
                tabIndex={appearance.tabIndex} title={path} className="document-tabs__label"
                onClick={() => select(path)}
                onKeyDown={event => handleTabKeyDown(event, index, path)}>
                <FileText size={15} aria-hidden="true" />
                <span className="document-tabs__name">{tab.entry.filename}{directory && <span className="document-tabs__directory"> · {directory}</span>}</span>
                <span className="document-tabs__dirty" data-dirty={appearance.dirty} aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" className="document-tabs__close"
                aria-label={`${translate(locale, 'document.closeTab')} ${tab.entry.filename}`}
                onClick={() => close(path)}><X size={13} /></Button>
            </fieldset>
            </DocumentTabMenu>
          )
        })}
        {drafts.map((draft, index) => <DraftTabItem key={draft.id} draft={draft} active={draft.id === options.activeDraftId} locale={locale}
          onSelect={() => options.onSelectDraft?.(draft.id)} onClose={() => options.onCloseDraft?.(draft.id)}
          onKeyDown={event => handleTabKeyDown(event, tabs.length + index, draft.id)} />)}
      </div>
      <Button variant="ghost" size="icon" className="document-tabs__new"
        aria-label={translate(locale, 'document.new')} onClick={() => onCreate()}><Plus size={16} /></Button>
      <div className="document-tabs__drag-space" data-tauri-drag-region />
      <DocumentActionSlot />
      <DocumentListRenameDialog entry={renaming} locale={locale} onClose={() => setRenaming(null)}
        onRename={stem => renaming ? onRenameFilename?.(renaming.path, stem) : undefined} />
    </div>
  )
}
