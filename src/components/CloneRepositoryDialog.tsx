import { type ChangeEvent, type FormEvent, useCallback, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isTauri, mockInvoke } from '../mock-tauri/index'
import { createTranslator, type AppLocale } from '../lib/i18n'

type CloneStatus = 'idle' | 'cloning' | 'error'
type CloneAttemptResult =
  | { ok: true }
  | { ok: false; errorMessage: string }
type CloneRequest = Record<string, unknown> & {
  url: string
  localPath: string
}

interface CloneRepositoryDialogProps {
  open: boolean
  locale?: AppLocale
  onClose: () => void
  onRepositoryCloned: (path: string, label: string) => void
}

interface CloneRepositoryFormState {
  locale: AppLocale
  repoUrl: string
  localPath: string
  cloneStatus: CloneStatus
  cloneError: string | null
  isCloning: boolean
  isCloneDisabled: boolean
  handleClose: () => void
  handleRepoUrlChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleLocalPathChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleClone: () => Promise<void>
}

interface CloneRepositoryInputsProps {
  locale: AppLocale
  repoUrl: string
  localPath: string
  isCloning: boolean
  handleRepoUrlChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleLocalPathChange: (event: ChangeEvent<HTMLInputElement>) => void
}

function tauriCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(cmd, args) : mockInvoke<T>(cmd, args)
}

function repoNameFromUrl(request: Pick<CloneRequest, 'url'>): string {
  const trimmed = request.url.trim().replace(/\/+$/g, '')
  if (!trimmed) return ''
  const segment = trimmed.split(/[/:]/).pop() ?? ''
  return segment.replace(/\.git$/i, '')
}

function suggestedPathFromUrl(request: Pick<CloneRequest, 'url'>): string {
  const repoName = repoNameFromUrl(request)
  return repoName ? `~/Documents/${repoName}` : ''
}

function labelFromPath(request: Pick<CloneRequest, 'localPath'>, fallback: string): string {
  const trimmed = request.localPath.trim().replace(/\/+$/g, '')
  return trimmed.split('/').pop() || fallback
}

function shouldSyncSuggestedPath(localPath: string, pathDirty: boolean, previousSuggestedPath: string): boolean {
  return !pathDirty || !localPath.trim() || localPath === previousSuggestedPath
}

async function attemptClone(request: CloneRequest): Promise<CloneAttemptResult> {
  try {
    await tauriCall<string>('clone_git_repo', request)
    return { ok: true }
  } catch (error) {
    return { ok: false, errorMessage: String(error) }
  }
}

function useCloneRepositoryForm(onClose: () => void, onRepositoryCloned: (path: string, label: string) => void, locale: AppLocale): CloneRepositoryFormState {
  const [repoUrl, setRepoUrl] = useState('')
  const [localPath, setLocalPath] = useState('')
  const [pathDirty, setPathDirty] = useState(false)
  const [cloneStatus, setCloneStatus] = useState<CloneStatus>('idle')
  const [cloneError, setCloneError] = useState<string | null>(null)
  const cloneInFlightRef = useRef(false)
  const previousSuggestedPathRef = useRef('')

  const resetState = useCallback(() => {
    setRepoUrl('')
    setLocalPath('')
    setPathDirty(false)
    setCloneStatus('idle')
    setCloneError(null)
    previousSuggestedPathRef.current = ''
  }, [])

  const handleClose = useCallback(() => {
    if (cloneInFlightRef.current) return
    resetState()
    onClose()
  }, [onClose, resetState])

  const handleRepoUrlChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setRepoUrl(value)
    setCloneError(null)

    const nextSuggestedPath = suggestedPathFromUrl({ url: value })
    const previousSuggestedPath = previousSuggestedPathRef.current

    if (shouldSyncSuggestedPath(localPath, pathDirty, previousSuggestedPath)) {
      setLocalPath(nextSuggestedPath)
    }

    previousSuggestedPathRef.current = nextSuggestedPath
  }, [localPath, pathDirty])

  const handleLocalPathChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setPathDirty(true)
    setLocalPath(value)
    setCloneError(null)
  }, [])

  const handleClone = useCallback(async () => {
    const trimmedUrl = repoUrl.trim()
    const trimmedPath = localPath.trim()
    const request = { url: trimmedUrl, localPath: trimmedPath }
    if (!request.url || !request.localPath || cloneInFlightRef.current) return

    cloneInFlightRef.current = true
    setCloneStatus('cloning')
    setCloneError(null)
    const result = await attemptClone(request)
    cloneInFlightRef.current = false

    if (result.ok) {
      onRepositoryCloned(request.localPath, labelFromPath({ localPath: request.localPath }, createTranslator(locale)('cloneRepository.fallbackName')))
      handleClose()
      return
    }

    setCloneStatus('error')
    setCloneError(result.errorMessage)
  }, [handleClose, localPath, onRepositoryCloned, repoUrl, locale])

  const isCloning = cloneStatus === 'cloning'

  return {
    locale,
    repoUrl,
    localPath,
    cloneStatus,
    cloneError,
    isCloning,
    isCloneDisabled: !repoUrl.trim() || !localPath.trim() || isCloning,
    handleClose,
    handleRepoUrlChange,
    handleLocalPathChange,
    handleClone,
  }
}

function CloneRepositoryInputs(options: CloneRepositoryInputsProps) {
  const { repoUrl, localPath, isCloning, handleRepoUrlChange, handleLocalPathChange, locale } = options
  const t = createTranslator(locale)
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-foreground" htmlFor="clone-repo-url">{t('cloneRepository.url')}</label>
        <Input
          id="clone-repo-url"
          placeholder={t('cloneRepository.urlPlaceholder')}
          value={repoUrl}
          disabled={isCloning}
          onChange={handleRepoUrlChange}
          data-testid="clone-repo-url"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-foreground" htmlFor="clone-repository-path">{t('cloneRepository.localFolder')}</label>
        <Input
          id="clone-repository-path"
          placeholder={t('cloneRepository.pathPlaceholder')}
          value={localPath}
          disabled={isCloning}
          onChange={handleLocalPathChange}
          data-testid="clone-repository-path"
        />
      </div>
    </>
  )
}

function CloneRepositoryForm(form: CloneRepositoryFormState) {
  const t = createTranslator(form.locale)
  const { handleClone } = form
  const handleSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleClone()
  }, [handleClone])
  return (
    <form className="flex flex-col gap-4 py-2" onSubmit={handleSubmit} data-testid="clone-repository-form" aria-busy={form.isCloning}>
      <CloneRepositoryInputs {...form} />
      <p className="text-xs text-muted-foreground">
        {form.isCloning
          ? t('cloneRepository.progress')
          : t('cloneRepository.authentication')}
      </p>
      {form.cloneError && (
        <p className="text-xs text-destructive" data-testid="clone-repository-error">{t('cloneRepository.failed', { error: form.cloneError })}</p>
      )}
      <DialogFooter className="flex-row items-center justify-end sm:justify-end">
        <Button type="button" variant="outline" onClick={form.handleClose} disabled={form.isCloning} data-testid="clone-repository-cancel">
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={form.isCloneDisabled} data-testid="clone-repository-submit">
          {form.cloneStatus === 'cloning' ? t('cloneRepository.cloning') : t('cloneRepository.submit')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function CloneRepositoryDialog({ open, onClose, onRepositoryCloned, locale = 'en' }: CloneRepositoryDialogProps) {
  const t = createTranslator(locale)
  const form = useCloneRepositoryForm(onClose, onRepositoryCloned, locale)
  const { handleClose, isCloning } = form
  const handleOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen && !isCloning) handleClose()
  }, [handleClose, isCloning])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[520px]" data-testid="clone-repository-modal">
        <DialogHeader>
          <DialogTitle>{t('cloneRepository.title')}</DialogTitle>
          <DialogDescription>
            {t('cloneRepository.description')}
          </DialogDescription>
        </DialogHeader>

        <CloneRepositoryForm {...form} />
      </DialogContent>
    </Dialog>
  )
}
