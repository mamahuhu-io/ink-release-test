import { useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { isTauri } from '../mock-tauri/index'
import type { createTranslator } from '../lib/i18n'
import { parseTheme } from '../lib/themes/themeSchema'
import type { ThemePackageData } from '../lib/themes/themePackageSchema'
import { readThemeDirectory } from '../lib/themes/themePackageStorage'
import { importThemePackage, useCustomTheme } from '../lib/themes/themeRuntime'
import { trackEvent } from '../lib/telemetry'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

type Translate = ReturnType<typeof createTranslator>

function usePackageImport() {
  const library = useCustomTheme()
  const [pending, setPending] = useState<ThemePackageData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const locked = useRef(false)
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return
    locked.current = true; setBusy(true); setError('')
    try { await action() } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      trackEvent('custom_theme_action_failed', { reason: 'package_import' })
    } finally { locked.current = false; setBusy(false) }
  }
  const importData = async (data: ThemePackageData) => {
    const theme = parseTheme(data.manifest)
    if (library.themes.some(item => item.id === theme.id)) { setPending(data); return }
    await importThemePackage(data)
  }
  const replace = () => { void run(async () => {
    if (pending) await importThemePackage(pending, true)
    setPending(null)
  }) }
  return { pending, setPending, busy, error, run, importData, replace }
}

export function ThemePackageImport({ t, disabled }: { t: Translate; disabled: boolean }) {
  const state = usePackageImport()
  const input = useRef<HTMLInputElement>(null)
  const choose = () => {
    if (!isTauri()) { input.current?.click(); return }
    void state.run(async () => {
      const path = await open({ directory: true, multiple: false })
      if (typeof path === 'string') await state.importData(await invoke<ThemePackageData>('read_theme_package', { path }))
    })
  }
  return <>
    <Button variant="outline" size="sm" disabled={disabled || state.busy} onClick={choose}>{t('settings.customTheme.importFolder')}</Button>
    {!isTauri() && <Input type="file" multiple className="hidden" data-testid="theme-import-folder" aria-label={t('settings.customTheme.importFolder')}
      ref={node => { input.current = node; node?.setAttribute('webkitdirectory', '') }}
      onChange={event => {
        const files = event.target.files
        if (files?.length) void state.run(async () => state.importData(await readThemeDirectory(files)))
        event.target.value = ''
      }} />}
    {state.error && <div role="alert" className="w-full text-xs text-destructive"><p>{t('settings.customTheme.packageFailed')}</p><p className="break-all">{state.error}</p></div>}
    <PackageReplacementDialog t={t} state={state} />
  </>
}

function PackageReplacementDialog({ t, state }: { t: Translate; state: ReturnType<typeof usePackageImport> }) {
  if (!state.pending) return null
  return <Dialog open onOpenChange={open => { if (!open && !state.busy) state.setPending(null) }}>
      <DialogContent><DialogHeader><DialogTitle>{t('settings.customTheme.replaceTitle')}</DialogTitle><DialogDescription>{t('settings.customTheme.replaceDescription')}</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" disabled={state.busy} onClick={() => state.setPending(null)}>{t('common.cancel')}</Button><Button disabled={state.busy} onClick={state.replace}>{t('settings.customTheme.replace')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
}
