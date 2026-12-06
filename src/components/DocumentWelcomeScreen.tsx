import { localizedStreamErrorMessage } from '../lib/localizedStreamError'
import { FolderOpen, Plus } from '@phosphor-icons/react'
import { OnboardingShell } from './OnboardingShell'
import { Button } from './ui/button'
import { translate, type AppLocale } from '../lib/i18n'

interface DocumentWelcomeScreenProps {
  onOpenDocument?: () => void
  onCreateDocument?: () => void
  onOpenFolder: () => void
  onCreateFolder: () => void
  creatingFolder: boolean
  error: string | null
  missingPath?: string
  locale?: AppLocale
}

export function DocumentWelcomeScreen({ onOpenDocument, onCreateDocument, onOpenFolder, onCreateFolder, creatingFolder, error, missingPath, locale = 'en' }: DocumentWelcomeScreenProps) {
  return <OnboardingShell testId="welcome-screen" contentClassName="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-background p-10">
    <h1 className="text-xl font-semibold">{translate(locale, 'onboarding.welcome.title')}</h1>
    {missingPath && <p className="break-all text-sm text-muted-foreground">{missingPath}</p>}
    <p className="text-sm text-muted-foreground">{translate(locale, 'document.subtitle')}</p>
    {onCreateDocument && <Button onClick={onCreateDocument} disabled={creatingFolder}><Plus size={18} />{translate(locale, 'document.new')}</Button>}
    {onOpenDocument && <Button onClick={onOpenDocument} disabled={creatingFolder}><FolderOpen size={18} />{translate(locale, 'document.open')}</Button>}
    <Button data-testid="welcome-open-folder" onClick={onOpenFolder} disabled={creatingFolder}><FolderOpen size={18} />{translate(locale, 'document.openFolder')}</Button>
    <Button variant="outline" onClick={onCreateFolder} disabled={creatingFolder}><Plus size={18} />{translate(locale, 'document.createFolder')}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{localizedStreamErrorMessage({ message: error, locale })}</p>}
  </OnboardingShell>
}
