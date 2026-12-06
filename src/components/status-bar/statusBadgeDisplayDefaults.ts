import type { AppLocale } from '../../lib/i18n'
import type { GitRemoteStatus } from '../../types'

export type OptionalGitRemoteStatus = GitRemoteStatus | null | undefined

export interface StatusBadgeDisplayOptions {
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

export function withStatusBadgeDefaults({ showSeparator = true, compact = false, locale = 'en' }: StatusBadgeDisplayOptions) {
  return { showSeparator, compact, locale }
}
