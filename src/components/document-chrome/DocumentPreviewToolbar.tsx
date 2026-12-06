import { ArrowSquareOut, ClipboardText, DotsThree, FolderOpen, Link } from '@phosphor-icons/react'
import { DocumentActionPortal } from './DocumentChrome'
import { Button } from '../ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu'
import { translate, type AppLocale } from '../../lib/i18n'
import '../DocumentTabs.css'

export function DocumentPreviewToolbar({ fileTypeLabel, canUseFileActions, locale = 'en', onOpenExternal, onRevealFile, onCopyFilePath, onCopyDeepLink }: {
  fileTypeLabel: string
  canUseFileActions: boolean
  locale?: AppLocale
  onOpenExternal: () => void
  onRevealFile?: () => void
  onCopyFilePath?: () => void
  onCopyDeepLink?: () => void
}) {
  return <DocumentActionPortal><div className="document-editor-actions" data-no-drag>
    <span className="document-mode-label" title={fileTypeLabel}>{translate(locale, 'document.mode.preview')}</span>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={translate(locale, 'document.actions')}><DotsThree size={18} /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onRevealFile && <DropdownMenuItem onSelect={onRevealFile} disabled={!canUseFileActions}><FolderOpen size={16} />{translate(locale, 'editor.toolbar.revealFile')}</DropdownMenuItem>}
        {onCopyFilePath && <DropdownMenuItem onSelect={onCopyFilePath} disabled={!canUseFileActions}><ClipboardText size={16} />{translate(locale, 'editor.toolbar.copyFilePath')}</DropdownMenuItem>}
        {onCopyDeepLink && <DropdownMenuItem onSelect={onCopyDeepLink} disabled={!canUseFileActions}><Link size={16} />{translate(locale, 'filePreview.copyDeepLink')}</DropdownMenuItem>}
        <DropdownMenuItem onSelect={onOpenExternal} disabled={!canUseFileActions}><ArrowSquareOut size={16} />{translate(locale, 'document.openExternal')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div></DocumentActionPortal>
}
