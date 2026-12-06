import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())

it('loads only the requested catalog and reuses the completed request', async () => {
  const locale = await import('./i18n')
  expect(locale.isLocaleLoaded('en')).toBe(true)
  expect(locale.isLocaleLoaded('zh-CN')).toBe(false)
  await Promise.all([locale.loadLocale('zh-CN'), locale.loadLocale('zh-CN')])
  expect(locale.translate('zh-CN', 'document.new')).not.toBe('New document')
  expect(locale.isLocaleLoaded('fr-FR')).toBe(false)
  await locale.loadLocale('fr-FR')
  expect(locale.isLocaleLoaded('fr-FR')).toBe(true)
})
