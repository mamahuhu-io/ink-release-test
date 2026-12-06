import type { DraftCloseChoice } from './draftClosePlan'
import type { DraftDocument, OpenDocument } from '../models/openDocument'
import { pickDocumentDestination } from '../utils/documentDialogs'
import { isTauri } from '../mock-tauri/index'
import { translate, type AppLocale } from './i18n'

export function draftFilename(document: DraftDocument, fallback: string): string {
  const heading = document.content.match(/^#\s+(.+)$/mu)?.[1]
  const name = Array.from(heading || document.suggestedName || fallback, character => character.charCodeAt(0) < 32 ? '-' : character).join('').replace(/[<>:"/\\|?*]/gu, '-').replace(/[. ]+$/gu, '').trim().slice(0,120) || fallback
  const stem = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(name) ? `document-${name}` : name
  return /\.md$/iu.test(stem) ? stem : `${stem}.md`
}
export function pickDraftDestination(document: DraftDocument, locale: AppLocale, previous?: string | null): Promise<string | null> {
  const filename = draftFilename(document, translate(locale, 'document.untitled'))
  const directory = document.suggestedDirectory?.replace(/[\\/]$/u, '')
  return pickDocumentDestination(previous || (directory ? `${directory}/${filename}` : filename), locale)
}
export async function confirmDraftReplacement(path: string, locale: AppLocale): Promise<boolean> {
  const text = `${path}\n${translate(locale, 'document.rename.exists')}`
  if (!isTauri()) return window.confirm(text)
  const { ask } = await import('@tauri-apps/plugin-dialog')
  return ask(text, { title: translate(locale, 'document.saveAs'), kind: 'warning', okLabel: translate(locale, 'editor.find.replace'), cancelLabel: translate(locale, 'common.cancel') })
}

export async function chooseDraftClose(document: OpenDocument, locale: AppLocale): Promise<DraftCloseChoice> {
  const save = translate(locale, 'common.save')
  const discard = translate(locale, 'documentList.changes.discard')
  const cancel = translate(locale, 'common.cancel')
  const title = translate(locale, 'document.unsaved')
  const name = document.kind === 'file' ? document.entry.filename : document.suggestedName || document.content.match(/^#\s+(.+)$/mu)?.[1] || translate(locale, 'document.untitled')
  let answer: string | null
  if (isTauri()) {
    const { message } = await import('@tauri-apps/plugin-dialog')
    answer = await message(name, { title, kind: 'warning', buttons: { yes: save, no: discard, cancel } })
  } else answer = window.prompt(`${title}\n${name}\n${save} / ${discard} / ${cancel}`, cancel)
  return answer === save ? 'save' : answer === discard ? 'discard' : 'cancel'
}
