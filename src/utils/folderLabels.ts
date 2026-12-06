import { resolveEffectiveLocale, translate, type AppLocale } from '../lib/i18n'

function folderLabelLocale(locale?: AppLocale): AppLocale {
  return locale ?? resolveEffectiveLocale(typeof document === 'undefined' ? 'en' : document.documentElement.lang)
}

export function labelFromPath(
  path: string,
  locale?: AppLocale,
): string {
  const effectiveLocale = folderLabelLocale(locale)
  const trimmed = path.trim().replace(/[\\/]+$/g, '')
  return trimmed.split(/[\\/]/).pop() || translate(effectiveLocale, 'status.folder.default')
}
