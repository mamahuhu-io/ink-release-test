import { useState } from 'react'
import { FolderOpen } from '@phosphor-icons/react'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import type { RecentFolder } from '../models/documentRoots'
import type { AppLocale } from '../lib/i18n'

interface DocumentFolderMenuProps {
  recentFolders: RecentFolder[]
  documentRootPath: string
  onSelectFolder: (path: string) => void
  onOpenFolder?: () => void
  onCreateFolder?: () => void
  onCloneRepository?: () => void
  locale?: AppLocale
  compact?: boolean
}
import { translate } from '../lib/i18n'

export function DocumentFolderMenu({ recentFolders, documentRootPath, onSelectFolder, onOpenFolder, onCreateFolder, onCloneRepository, locale = 'en' }: DocumentFolderMenuProps) {
  const [open, setOpen] = useState(false)
  const run = (action: (() => void) | undefined) => { setOpen(false); action?.() }
  const current = recentFolders.find(folder => folder.path === documentRootPath)
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="ghost" className="h-6 max-w-48 gap-1 px-1 text-xs" aria-label={translate(locale, 'document.files')} data-testid="status-folder-trigger">
        <FolderOpen size={14} /><span className="truncate">{current?.label ?? documentRootPath.split('/').pop()}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent side="top" align="start" className="flex max-h-96 w-72 flex-col gap-1 overflow-auto p-2">
      {recentFolders.map(folder => <Button key={folder.path} variant="ghost" className="justify-start text-xs" title={folder.path}
        data-testid={`folder-menu-item-${folder.label}`} onClick={() => run(() => onSelectFolder(folder.path))}>{folder.label}</Button>)}
      <Button variant="ghost" className="justify-start text-xs" onClick={() => run(onOpenFolder)}>{translate(locale, 'document.openFolder')}</Button>
      {onCreateFolder && <Button variant="ghost" className="justify-start text-xs" onClick={() => run(onCreateFolder)}>{translate(locale, 'document.createFolder')}</Button>}
      {onCloneRepository && <Button variant="ghost" className="justify-start text-xs" onClick={() => run(onCloneRepository)}>{translate(locale, 'status.folder.cloneGit')}</Button>}
    </PopoverContent>
  </Popover>
}
