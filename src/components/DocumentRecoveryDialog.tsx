import { localizedStreamErrorMessage } from '../lib/localizedStreamError'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { acknowledgeDocumentDraft, listDocumentDrafts, type DocumentDraft } from '../utils/documentDrafts'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'

interface RecoveryProps {
  roots: string[]
  files?: readonly string[]
  ready: boolean
  locale: AppLocale
  read: (path: string) => Promise<string>
  recover: (draft: DocumentDraft) => Promise<void>
}

export function DocumentRecoveryDialog({ roots, files = [], ready, locale, read, recover }: RecoveryProps) {
  const [drafts, setDrafts] = useState<DocumentDraft[]>([])
  const [dismissed, setDismissed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const checked = useRef(new Set<string>())
  const rootKey = JSON.stringify([roots, files])
  const inspect = useEffectEvent(async (cancelled: () => boolean) => {
    const pending: DocumentDraft[] = []
    for (const draft of listDocumentDrafts(roots, files)) {
      if (checked.current.has(draft.path)) continue
      const disk = await read(draft.path).catch(() => null)
      if (cancelled()) return
      checked.current.add(draft.path)
      if (disk === draft.content) acknowledgeDocumentDraft(draft.path, draft.content)
      else pending.push(draft)
    }
    if (pending.length && !cancelled()) setDrafts(current => [...current, ...pending])
  })
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    void inspect(() => cancelled).catch(error => setError(String(error)))
    return () => { cancelled = true }
  }, [ready, rootKey])

  const restore = async () => {
    setBusy(true)
    setError('')
    try {
      for (const draft of drafts) {
        await recover(draft)
        setDrafts(current => current.filter(item => item !== draft))
        trackEvent('document_draft_recovered')
      }
    } catch (error) { setError(String(error)) }
    finally { setBusy(false) }
  }
  const t = createTranslator(locale)
  return <Dialog open={!dismissed && drafts.length > 0} onOpenChange={open => { if (!open && !busy) setDismissed(true) }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{t('document.recovery.title')}</DialogTitle><DialogDescription>{t('document.recovery.description')}</DialogDescription></DialogHeader>
      <ul className="max-h-48 overflow-auto text-sm">{drafts.map(draft => <li key={draft.path} title={draft.path}>{draft.path.split('/').pop()}</li>)}</ul>
      {error && <p role="alert" className="text-sm text-destructive">{localizedStreamErrorMessage({ message: error, locale })}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => setDismissed(true)}>{t('common.cancel')}</Button>
        <Button disabled={busy} onClick={() => { void restore() }}>{t('document.recovery.restore')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
