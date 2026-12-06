import { Code, SidebarSimple } from '@phosphor-icons/react'
import { Button } from '../ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '../ui/dropdown-menu'
import { ActionTooltip } from '../ui/action-tooltip'
import { translate } from '../../lib/i18n'
import { formatShortcutDisplay } from '../../hooks/appCommandCatalog'
import { trackEvent } from '../../lib/telemetry'
import { documentRenderedMode, type DocumentToolbarModel } from './documentToolbarModel'

export function DocumentModeMenu({ model }: { model: DocumentToolbarModel }) {
  const { locale = 'en', effectiveRawMode, forceRawMode } = model
  if (forceRawMode) {
    const label = translate(locale, effectiveRawMode ? 'document.mode.source' : documentRenderedMode(model))
    return <span className="document-mode-label" aria-label={label} title={label}><Code size={16} aria-hidden="true" /></span>
  }
  const label = translate(locale, effectiveRawMode ? 'editor.toolbar.rawReturn' : 'editor.toolbar.rawOpen')
  return <ActionTooltip copy={{ label, shortcut: formatShortcutDisplay({ display: '⌘\\' }) }} side="bottom">
    <Button variant="ghost" size="icon" aria-label={label} aria-pressed={effectiveRawMode}
      data-active={effectiveRawMode} disabled={model.diffLoading} onClick={() => {
        trackEvent('document_editor_mode_selected', { mode: effectiveRawMode ? 'rendered' : 'source', source: 'topbar' })
        model.onToggleRaw()
      }}>
      <Code size={16} aria-hidden="true" />
    </Button>
  </ActionTooltip>
}

export function DocumentPanelItems({ model }: { model: DocumentToolbarModel }) {
  const { locale = 'en' } = model
  const canShowContents = !model.isHtmlPreview && !model.isSheet && !model.effectiveRawMode && !model.diffMode
  return <>
    {canShowContents && model.onToggleTableOfContents && <DropdownMenuCheckboxItem checked={Boolean(model.showTableOfContents)} onSelect={model.onToggleTableOfContents}>
      {translate(locale, model.showTableOfContents ? 'editor.toolbar.closeTableOfContents' : 'editor.toolbar.openTableOfContents')}
    </DropdownMenuCheckboxItem>}
    <DropdownMenuCheckboxItem checked={!model.inspectorCollapsed} onSelect={model.onToggleInspector}>{translate(locale, 'status.history.label')}</DropdownMenuCheckboxItem>
  </>
}

export function DocumentPanelMenu({ model }: { model: DocumentToolbarModel }) {
  const label = translate(model.locale ?? 'en', 'document.panels')
  const active = Boolean(model.showTableOfContents || !model.inspectorCollapsed)
  return <DropdownMenu>
    <ActionTooltip copy={{ label }} side="bottom">
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="document-panel-button" aria-label={label} data-active={active}>
        <SidebarSimple size={16} weight={active ? 'fill' : 'regular'} />
      </Button></DropdownMenuTrigger>
    </ActionTooltip>
    <DropdownMenuContent align="end"><DocumentPanelItems model={model} /></DropdownMenuContent>
  </DropdownMenu>
}
