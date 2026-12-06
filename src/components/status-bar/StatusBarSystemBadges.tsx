import { CircleNotch as Loader2, Pulse } from '@phosphor-icons/react'
import { translate, type AppLocale } from '../../lib/i18n'
import { ICON_STYLE } from './styles'
import { StatusBarSeparator, StatusBarAction } from './StatusBarBadgePrimitives'

type OfflineBadgeInput = {
  isOffline?: boolean
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

type FolderReloadingBadgeInput = {
  isReloading?: boolean
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

type PulseBadgeInput = {
  onClick?: () => void
  disabled?: boolean
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

export function OfflineBadge({
  isOffline,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: OfflineBadgeInput) {
  if (!isOffline) return null

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <span
        style={{
          ...ICON_STYLE,
          color: 'var(--destructive)',
          background: 'var(--feedback-error-bg)',
          borderRadius: 999,
          padding: '2px 6px',
          fontWeight: 600,
        }}
        title={translate(locale, 'status.offline.title')}
        data-testid="status-offline"
      >
        <span aria-hidden="true" style={{ fontSize: 10, lineHeight: 1 }}>
          ●
        </span>
        {compact ? null : translate(locale, 'status.offline.label')}
      </span>
    </>
  )
}

export function FolderReloadingBadge({
  isReloading,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: FolderReloadingBadgeInput) {
  if (!isReloading) return null

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={{ label: translate(locale, 'status.folder.reloadingTooltip') }}
        testId="status-folder-reloading"
        compact={compact}
      >
        <span style={ICON_STYLE}>
          <Loader2 size={13} className="animate-spin" />
          {compact ? null : translate(locale, 'status.folder.reloading')}
        </span>
      </StatusBarAction>
    </>
  )
}

export function PulseBadge({
  onClick,
  disabled,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: PulseBadgeInput) {
  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={{
          label: translate(locale, disabled ? 'status.history.onlyGit' : 'status.history.open'),
        }}
        onClick={disabled ? undefined : onClick}
        testId="status-pulse"
        disabled={Boolean(disabled)}
        compact={compact}
      >
        <span style={ICON_STYLE}>
          <Pulse size={13} />
          {compact ? null : translate(locale, 'status.history.label')}
        </span>
      </StatusBarAction>
    </>
  )
}
