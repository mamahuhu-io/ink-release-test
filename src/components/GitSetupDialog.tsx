import { createTranslator, type AppLocale } from '../lib/i18n'
import { localizedStreamErrorMessage } from '../lib/localizedStreamError'
import { GitBranch } from '@phosphor-icons/react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface GitSetupDialogProps {
  locale?: AppLocale
  open: boolean
  onInitGit: () => Promise<void>
  onDismiss: () => void
  onNeverForFolder?: () => void
}

export function GitSetupDialog({ open, onInitGit, onDismiss, onNeverForFolder, locale = 'en' }: GitSetupDialogProps) {
  const t = createTranslator(locale)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async () => {
    setCreating(true)
    setError(null)
    try {
      await onInitGit()
    } catch (err) {
      setError(t('git.setup.failed', {
        error: localizedStreamErrorMessage({
          message: err instanceof Error ? err.message : String(err),
          locale,
        }),
      }))
      setCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen && !creating) onDismiss()
    }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <GitBranch size={18} />
          </div>
          <DialogTitle>{t('git.setup.title')}</DialogTitle>
          <DialogDescription>
            {t('git.setup.description')}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p className="m-0 rounded-md bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onNeverForFolder} disabled={creating}>
            {t('git.setup.never')}
          </Button>
          <Button variant="outline" onClick={onDismiss} disabled={creating}>
            {t('git.setup.notNow')}
          </Button>
          <Button onClick={handleCreate} disabled={creating}>
            {creating ? t('git.setup.initializing') : t('git.setup.initialize')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
