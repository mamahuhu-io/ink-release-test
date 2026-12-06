import { useState, type FormEvent } from 'react'
import type { AppLocale } from '../../lib/i18n'
import { translate } from '../../lib/i18n'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog'

export function DocumentCreateFolderDialog({ locale, onClose, onCreate }: {
  locale: AppLocale
  onClose: () => void
  onCreate: (name: string) => Promise<boolean>
}) {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || pending) return
    setPending(true)
    try { await onCreate(name) } finally { setPending(false) }
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent aria-describedby={undefined}>
      <DialogTitle>{translate(locale, 'document.createFolder')}</DialogTitle>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input aria-label={translate(locale, 'sidebar.folder.newName')} placeholder={translate(locale, 'sidebar.folder.name')}
          value={name} onChange={event => setName(event.target.value)} data-testid="new-folder-input" />
        <Button type="submit" disabled={pending || !name.trim()}>{translate(locale, 'document.createFolder')}</Button>
      </form>
    </DialogContent>
  </Dialog>
}
