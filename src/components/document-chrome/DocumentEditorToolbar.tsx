import { useState } from 'react'
import { ArrowsClockwise, ClipboardText, DotsThree, FilePdf, FolderOpen, GitBranch, PencilSimple, Trash } from '@phosphor-icons/react'
import { Button } from '../ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuCheckboxItem } from '../ui/dropdown-menu'
import { TooltipProvider } from '../ui/tooltip'
import { ActionTooltip } from '../ui/action-tooltip'
import { DocumentActionPortal } from './DocumentChrome'
import { DocumentRenameDialog } from './DocumentRenameDialog'
import { DocumentModeMenu, DocumentPanelItems, DocumentPanelMenu } from './DocumentViewMenus'
import { documentTitleFilename, type DocumentToolbarModel } from './documentToolbarModel'
import { translate } from '../../lib/i18n'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import { trackEvent } from '../../lib/telemetry'
import '../DocumentTabs.css'

export type { DocumentToolbarModel } from './documentToolbarModel'

function FileItems({ model, requestRename }: { model: DocumentToolbarModel; requestRename: (stem?: string) => void }) {
  const { activeTab, locale = 'en' } = model
  if (!activeTab) return null
  const { entry } = activeTab
  const titleStem = documentTitleFilename(model)
  return <>
    {isMarkdownEntry(entry) && model.onRenameFilename && <>
      <DropdownMenuItem onSelect={() => requestRename()}><PencilSimple size={16} />{translate(locale, 'editor.filename.rename')}</DropdownMenuItem>
      {titleStem && <DropdownMenuItem onSelect={() => requestRename(titleStem)}><ArrowsClockwise size={16} />{translate(locale, 'editor.filename.renameToTitle')}</DropdownMenuItem>}
      <DropdownMenuSeparator />
    </>}
    {model.onRevealFile && <DropdownMenuItem onSelect={() => model.onRevealFile?.(entry.path)}><FolderOpen size={16} />{translate(locale, 'editor.toolbar.revealFile')}</DropdownMenuItem>}
    {model.onCopyFilePath && <DropdownMenuItem onSelect={() => model.onCopyFilePath?.(entry.path)}><ClipboardText size={16} />{translate(locale, 'editor.toolbar.copyFilePath')}</DropdownMenuItem>}
    {model.onCopyGitUrl && <DropdownMenuItem onSelect={() => model.onCopyGitUrl?.(entry)}><GitBranch size={16} />{translate(locale, "editor.toolbar.copyDocumentGitUrl")}</DropdownMenuItem>}
  </>
}

function usesHtmlPreview({ 'isHtmlPreview': active }: Pick<DocumentToolbarModel, 'isHtmlPreview'>): boolean {
  return active
}

function ViewItems({ model }: { model: DocumentToolbarModel }) {
  const { locale = 'en' } = model
  return <>
    {!usesHtmlPreview(model) && !model.isSheet && model.onToggleDocumentWidth && <DropdownMenuCheckboxItem checked={model.documentWidth === 'wide'} onSelect={model.onToggleDocumentWidth}>
      {translate(locale, model.documentWidth === 'wide' ? 'document.command.widthNormal' : 'document.command.widthWide')}
    </DropdownMenuCheckboxItem>}
    <DocumentPanelItems model={model} />
    {model.showDiffToggle && <DropdownMenuCheckboxItem checked={model.diffMode} disabled={model.diffLoading} onSelect={model.onToggleDiff}>{translate(locale, 'editor.toolbar.gitDiff')}</DropdownMenuCheckboxItem>}
  </>
}

function MoreMenu({ model, requestRename }: { model: DocumentToolbarModel; requestRename: (stem?: string) => void }) {
  const { locale = 'en', activeTab } = model
  const label = translate(locale, 'document.actions')
  return <DropdownMenu onOpenChange={open => { if (open) trackEvent('document_actions_opened', { source: 'topbar' }) }}>
    <ActionTooltip copy={{ label }} side="bottom">
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={label}><DotsThree size={18} /></Button></DropdownMenuTrigger>
    </ActionTooltip>
    <DropdownMenuContent align="end" className="min-w-52">
      <FileItems model={model} requestRename={requestRename} />
      <DropdownMenuSeparator />
      <ViewItems model={model} />
      {model.onExportPdf && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={model.onExportPdf}><FilePdf size={16} />{translate(locale, 'document.menu.exportPdf')}</DropdownMenuItem>
      </>}
      {model.onDeleteDocument && activeTab && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => model.onDeleteDocument?.(activeTab.entry.path)}><Trash size={16} />{translate(locale, 'document.delete')}</DropdownMenuItem>
      </>}
    </DropdownMenuContent>
  </DropdownMenu>
}

function ActiveDocumentToolbar({ model }: { model: DocumentToolbarModel }) {
  const [rename, setRename] = useState<{ stem?: string } | null>(null)
  const { activeTab, locale = 'en' } = model
  return <TooltipProvider>
    <div className="document-editor-actions" data-no-drag>
      <DocumentModeMenu model={model} />
      <DocumentPanelMenu model={model} />
      <MoreMenu model={model} requestRename={stem => setRename({ stem })} />
    </div>
    <DocumentRenameDialog entry={rename ? activeTab?.entry ?? null : null} locale={locale} initialFilenameStem={rename?.stem}
      onClose={() => setRename(null)} onRename={stem => activeTab ? model.onRenameFilename?.(activeTab.entry.path, stem) : undefined} />
  </TooltipProvider>
}

export function DocumentEditorToolbar({ model }: { model: DocumentToolbarModel }) {
  if (!model.activeTab || model.isDocumentContentLoading) return null
  return <DocumentActionPortal><ActiveDocumentToolbar key={model.activeTab.entry.path} model={model} /></DocumentActionPortal>
}
