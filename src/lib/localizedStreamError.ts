import {
  EN_TRANSLATIONS,
  translate,
  type AppLocale,
  type TranslationKey,
  type TranslationValues,
} from './i18n'

const LOCALIZED_ERROR_PREFIX = 'ink:i18n-error:'

interface LocalizedStreamErrorRequest {
  message: string
  locale: AppLocale
  t?: (key: TranslationKey, values?: TranslationValues) => string
}

interface LocalizedErrorPayload {
  key: TranslationKey
  values?: TranslationValues
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function translationValuesFrom(value: unknown): TranslationValues | undefined {
  if (!isRecord(value)) return undefined

  const values: TranslationValues = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' || typeof item === 'number') {
      values[key] = item
    }
  }
  return values
}

function isTranslationKey(value: unknown): value is TranslationKey {
  return typeof value === 'string' && Object.hasOwn(EN_TRANSLATIONS, value)
}

function parseLocalizedErrorPayload(message: string): LocalizedErrorPayload | null {
  if (!message.startsWith(LOCALIZED_ERROR_PREFIX)) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(message.slice(LOCALIZED_ERROR_PREFIX.length))
  } catch {
    return null
  }

  if (!isRecord(parsed) || !isTranslationKey(parsed.key)) return null

  return {
    key: parsed.key,
    values: translationValuesFrom(parsed.values),
  }
}

export function localizedStreamErrorKey(message: string): TranslationKey | null {
  const markerIndex = message.indexOf(LOCALIZED_ERROR_PREFIX)
  if (markerIndex < 0) return null
  return parseLocalizedErrorPayload(message.slice(markerIndex))?.key ?? null
}

export function localizedStreamErrorMessage({
  message,
  locale,
  t,
}: LocalizedStreamErrorRequest): string {
  const markerIndex = message.indexOf(LOCALIZED_ERROR_PREFIX)
  if (markerIndex < 0) return message
  const payload = parseLocalizedErrorPayload(message.slice(markerIndex))
  if (!payload) return message
  const detail = t ? t(payload.key, payload.values) : translate(locale, payload.key, payload.values)
  return message.slice(0, markerIndex) + detail
}
