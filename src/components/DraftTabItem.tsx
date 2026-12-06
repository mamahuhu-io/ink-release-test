import { FileText, X } from '@phosphor-icons/react'
import type { KeyboardEvent } from 'react'
import type { OpenDocument } from '../models/openDocument'
import { translate, type AppLocale } from '../lib/i18n'
import { Button } from './ui/button'

export function DraftTabItem({ draft, active, locale, onSelect, onClose, onKeyDown }: {
  draft: OpenDocument; active: boolean; locale: AppLocale; onSelect: () => void; onClose: () => void; onKeyDown: (event: KeyboardEvent) => void
}) {
  const dirty = draft.kind === 'draft' || draft.revision !== draft.persistedRevision
  const title = draft.kind === 'file' ? draft.entry.filename : draft.suggestedName || draft.content.match(/^#\s+(.+)$/mu)?.[1] || translate(locale, 'document.untitled')
  return <fieldset aria-label={title} className="document-tabs__item m-0 border-0 p-0" data-active={active} data-no-drag>
    <Button variant="ghost" role="tab" aria-selected={active} tabIndex={active ? 0 : -1} onClick={onSelect}
      title={draft.kind === 'file' ? draft.entry.path : translate(locale, 'document.unsaved')} aria-description={dirty ? translate(locale, 'document.unsaved') : undefined}
      className="document-tabs__label" onKeyDown={onKeyDown}>
      <FileText size={15} aria-hidden="true" /><span className="document-tabs__name">{title}</span>
      <span className="document-tabs__dirty" data-dirty={dirty} aria-hidden="true" />
    </Button>
    <Button variant="ghost" size="icon" className="document-tabs__close" aria-label={`${translate(locale, 'document.closeTab')} ${title}`} onClick={onClose}><X size={13} /></Button>
  </fieldset>
}
