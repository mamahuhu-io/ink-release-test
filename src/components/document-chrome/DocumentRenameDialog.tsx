import { useId, useRef, useState, type FormEvent } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { translate, type AppLocale } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import type { FileEntry } from '../../types'

interface RenameProps {
  entry: FileEntry | null
  locale: AppLocale
  initialFilenameStem?: string
  onClose: () => void
  onRename: (stem: string) => void | Promise<unknown>
}

function normalizedStem(value: string): string {
  return value.trim().replace(/\.md$/i, '').trim()
}

function validStem(stem: string): boolean {
  return Boolean(stem) && stem !== '.' && stem !== '..' && !Array.from(stem).some(character => '\\/:*?"<>|'.includes(character))
    && !Array.from(stem).some(character => character.charCodeAt(0) < 32)
}

function RenameForm({ entry, locale, initialFilenameStem, onClose, onRename }: RenameProps & { entry: FileEntry }) {
  const inputId = useId()
  const [draft, setDraft] = useState(initialFilenameStem ?? normalizedStem(entry.filename))
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const inFlight = useRef(false)
  const stem = normalizedStem(draft)
  const invalid = !validStem(stem)
  const unchanged = stem === normalizedStem(entry.filename)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (invalid || unchanged || inFlight.current) return
    inFlight.current = true
    setPending(true)
    setFailed(false)
    trackEvent('document_rename_submitted', { source: initialFilenameStem ? 'title' : 'filename' })
    try {
      const result = await onRename(stem)
      if (result === false || result === null) setFailed(true)
      else onClose()
    } catch {
      setFailed(true)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">{translate(locale, 'documentList.rename.nameLabel')}</label>
      <Input id={inputId} value={draft} disabled={pending} aria-invalid={invalid} aria-describedby={`${inputId}-feedback`}
        onFocus={event => event.currentTarget.select()} onChange={event => { setDraft(event.target.value); setFailed(false) }} data-testid="document-list-rename-input" />
      <p id={`${inputId}-feedback`} role={failed || invalid ? 'alert' : undefined} className={`text-xs ${failed || invalid ? 'text-destructive' : 'text-muted-foreground'}`}>
        {translate(locale, failed ? 'document.rename.failed' : invalid ? 'document.rename.invalid' : 'document.rename.target', { filename: `${stem}.md` })}
      </p>
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{translate(locale, 'documentList.rename.cancel')}</Button>
      <Button type="submit" disabled={pending || invalid || unchanged}>{translate(locale, 'documentList.rename.confirm')}</Button>
    </DialogFooter>
  </form>
}

export function DocumentRenameDialog(props: RenameProps) {
  const { entry, locale, onClose } = props
  return <Dialog open={Boolean(entry)} onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent showCloseButton={false} className="sm:max-w-[420px]" data-testid="document-list-rename-dialog">
      <DialogHeader>
        <DialogTitle>{translate(locale, 'documentList.rename.title')}</DialogTitle>
        <DialogDescription className="break-all">{entry?.filename}</DialogDescription>
      </DialogHeader>
      {entry && <RenameForm key={`${entry.path}:${props.initialFilenameStem ?? ''}`} {...props} entry={entry} />}
    </DialogContent>
  </Dialog>
}
