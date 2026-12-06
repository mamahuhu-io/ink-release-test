import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { isTauri } from '../mock-tauri/index'
import type { createTranslator, TranslationKey } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import { importTheme, refreshThemes, selectTheme, useCustomTheme } from '../lib/themes/themeRuntime'
import { startThemeSync } from '../lib/themes/themeSync'
import { MAX_THEME_BYTES, parseTheme } from '../lib/themes/themeSchema'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { SelectControl, SettingsRow } from './SettingsControls'
import { ThemePackageImport } from './ThemePackageImport'

type Translate = ReturnType<typeof createTranslator>

function useThemeActions() {
  const library = useCustomTheme()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<TranslationKey | null>(null)
  const busyRef = useRef(false)
  useEffect(startThemeSync, [])
  const run = async (action: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    try { await action() } catch {
      setMessage('settings.customTheme.failed')
      trackEvent('custom_theme_action_failed', { reason: 'storage_or_import' })
    } finally { busyRef.current = false; setBusy(false) }
  }
  const importContent = async (content: string) => {
    try { parseTheme(content) } catch { setMessage('settings.customTheme.invalid'); return }
    const theme = parseTheme(content)
    if (library.themes.some(item => item.id === theme.id)) { setMessage('settings.customTheme.duplicate'); return }
    await importTheme(content)
  }
  return { library, busy, message, run, importContent }
}

export function CustomThemeSettings({ t }: { t: Translate }) {
  const { library, busy, message, run, importContent } = useThemeActions()
  const fileRef = useRef<HTMLInputElement>(null)
  const native = isTauri()
  const chooseImport = () => {
    if (!native) { fileRef.current?.click(); return }
    void run(async () => {
      const path = await open({ multiple: false, directory: false, filters: [{ name: 'JSON', extensions: ['json'] }] })
      if (typeof path === 'string') await importContent(await invoke<string>('read_theme_import', { path }))
    })
  }
  const importFile = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      if (file.size > MAX_THEME_BYTES) return importContent(' '.repeat(MAX_THEME_BYTES + 1))
      await importContent(await file.text())
    })
  }
  return (
    <SettingsRow label={t('settings.customTheme.label')} description={t('settings.customTheme.description')}>
      <div className="space-y-2" data-testid="settings-custom-theme">
        <div inert={busy || !library.loaded} aria-busy={busy}>
          <SelectControl value={library.selected.id} onValueChange={id => { void run(() => selectTheme(id)) }}
            options={library.themes.map(theme => ({ value: theme.id, label: theme.name }))}
            testId="settings-theme-package" ariaLabel={t('settings.customTheme.label')} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={busy || !library.loaded} onClick={chooseImport}>{t('settings.customTheme.import')}</Button>
          <ThemePackageImport t={t} disabled={busy || !library.loaded} />
          <Button variant="ghost" size="sm" disabled={busy || !library.loaded} onClick={() => { void run(() => selectTheme('default')) }}>{t('settings.customTheme.reset')}</Button>
          {native && <Button variant="ghost" size="sm" disabled={busy} onClick={() => { void run(async () => { await invoke('open_theme_directory') }) }}>{t('settings.customTheme.folder')}</Button>}
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => { void run(refreshThemes) }}>{t('settings.customTheme.reload')}</Button>
        </div>
        {!native && <Input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="theme-import-file"
          aria-label={t('settings.customTheme.import')} onChange={event => { importFile(event.target.files?.[0]); event.target.value = '' }} />}
        {message && <p role="alert" className="text-xs text-destructive">{t(message)}</p>}
        {library.error && <p role="alert" className="text-xs text-destructive">{t('settings.customTheme.failed')}</p>}
        {library.errorDetail && <p className="text-xs text-destructive break-all">{library.errorDetail}</p>}
        {library.rejected > 0 && <p role="status" className="text-xs text-muted-foreground">{t('settings.customTheme.recovered')}</p>}
      </div>
    </SettingsRow>
  )
}
