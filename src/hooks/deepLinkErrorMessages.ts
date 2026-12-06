import type { AppLocale } from '../lib/i18n'
import { translate } from '../lib/i18n'
import type { DeepLinkBuildError, DeepLinkOpenError } from '../utils/deepLinks'

function deepLinkOpenPathErrorMessage(
  error: Exclude<DeepLinkOpenError, 'missing_document_root' | 'unavailable_document_root' | 'unknown_document_root' | 'unsafe_path'>,
  locale: AppLocale,
): string {
  switch (error) {
    case 'ambiguous_document_root': return translate(locale, 'deepLinks.error.ambiguousDocumentRoot')
    case 'invalid_scheme': return translate(locale, 'deepLinks.error.invalidScheme')
    case 'malformed_url': return translate(locale, 'deepLinks.error.malformedUrl')
    case 'missing_file': return translate(locale, 'deepLinks.error.missingFile')
    case 'missing_path': return translate(locale, 'deepLinks.error.missingPath')
  }
}

export function deepLinkOpenErrorMessage(error: DeepLinkOpenError, locale: AppLocale): string {
  switch (error) {
    case 'missing_document_root': return translate(locale, 'deepLinks.error.missingDocumentRoot')
    case 'unavailable_document_root': return translate(locale, 'deepLinks.error.unavailableDocumentRoot')
    case 'unknown_document_root': return translate(locale, 'deepLinks.error.unknownDocumentRoot')
    case 'unsafe_path': return translate(locale, 'deepLinks.error.unsafePath')
    default: return deepLinkOpenPathErrorMessage(error, locale)
  }
}

export function deepLinkBuildErrorMessage(error: DeepLinkBuildError, locale: AppLocale): string {
  switch (error) {
    case 'outside_document_root': return translate(locale, 'deepLinks.error.outsideDocumentRoot')
    case 'unavailable_document_root': return translate(locale, 'deepLinks.error.unavailableDocumentRoot')
    case 'unknown_document_root': return translate(locale, 'deepLinks.error.unknownDocumentRoot')
    case 'unsafe_path': return translate(locale, 'deepLinks.error.unsafePath')
  }
}
