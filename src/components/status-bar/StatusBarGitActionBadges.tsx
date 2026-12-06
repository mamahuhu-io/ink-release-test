import type { OptionalGitRemoteStatus } from './statusBadgeDisplayDefaults'
import { CircleNotch as Loader2, GitBranch, GitCommit as GitCommitHorizontal, GitDiff } from '@phosphor-icons/react'
import type { ActionTooltipCopy } from '@/components/ui/action-tooltip'
import { Button } from '@/components/ui/button'
import { translate, type AppLocale } from '../../lib/i18n'
import type { GitRemoteStatus, LastCommitInfo } from '../../types'
import { openExternalUrl } from '../../utils/url'
import { ICON_STYLE } from './styles'
import { StatusBarSeparator, StatusBarAction } from './StatusBarBadgePrimitives'


type CommitBadgeInput = { info: LastCommitInfo; locale?: AppLocale }

type NoRemoteBadgeInput = {
  remoteStatus?: GitRemoteStatus | null
  onAddRemote?: () => void
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

type ChangesBadgeInput = {
  count: number
  onClick?: () => void
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

type CommitButtonInput = {
  onClick?: () => void
  remoteStatus?: GitRemoteStatus | null
  pending?: boolean
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

function isRemoteMissing(remoteStatus: OptionalGitRemoteStatus): boolean {
  return remoteStatus?.hasRemote === false
}

function commitButtonTooltipCopy(
  locale: AppLocale,
  remoteStatus: OptionalGitRemoteStatus,
): ActionTooltipCopy {
  return {
    label: isRemoteMissing(remoteStatus)
      ? translate(locale, 'status.commit.local')
      : translate(locale, 'status.commit.push'),
  }
}

export function CommitBadge({ info, locale = 'en' }: CommitBadgeInput) {
  const commitUrl = info.commitUrl

  if (commitUrl) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={() => openExternalUrl(commitUrl)}
        className="h-auto gap-1 rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
        style={ICON_STYLE}
        title={translate(locale, 'status.commit.openOnGitHub', {
          hash: info.shortHash,
        })}
        data-testid="status-commit-link"
      >
        <GitCommitHorizontal size={13} />
        {info.shortHash}
      </Button>
    )
  }

  return (
    <span style={ICON_STYLE} data-testid="status-commit-hash">
      <GitCommitHorizontal size={13} />
      {info.shortHash}
    </span>
  )
}

export function NoRemoteBadge({
  remoteStatus,
  onAddRemote,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: NoRemoteBadgeInput) {
  if (!isRemoteMissing(remoteStatus)) return null

  if (onAddRemote) {
    return (
      <>
        <StatusBarSeparator show={showSeparator} />
        <StatusBarAction
          copy={{ label: translate(locale, 'status.remote.add') }}
          onClick={onAddRemote}
          testId="status-no-remote"
          compact={compact}
        >
          <span style={ICON_STYLE}>
            <GitBranch size={12} />
            {compact ? null : translate(locale, 'status.remote.none')}
          </span>
        </StatusBarAction>
      </>
    )
  }

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <span
        style={{
          ...ICON_STYLE,
          color: 'var(--muted-foreground)',
          background: 'var(--hover)',
          borderRadius: 999,
          padding: '2px 6px',
          fontWeight: 600,
        }}
        title={translate(locale, 'status.remote.noneDescription')}
        data-testid="status-no-remote"
      >
        <GitBranch size={12} />
        {compact ? null : translate(locale, 'status.remote.none')}
      </span>
    </>
  )
}

export function ChangesBadge({
  count,
  onClick,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: ChangesBadgeInput) {
  if (count <= 0) return null

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={{ label: translate(locale, 'status.changes.view') }}
        onClick={onClick}
        testId="status-modified-count"
        compact={compact}
      >
        <span style={ICON_STYLE}>
          <GitDiff size={13} style={{ color: 'var(--accent-orange)' }} />
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--accent-orange)',
              color: 'var(--text-inverse)',
              borderRadius: 9,
              padding: '0 5px',
              fontSize: 11,
              fontWeight: 600,
              minWidth: 16,
              lineHeight: '16px',
            }}
          >
            {count}
          </span>
          {compact ? null : translate(locale, 'status.changes.label')}
        </span>
      </StatusBarAction>
    </>
  )
}

export function CommitButton({
  onClick,
  remoteStatus,
  pending = false,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: CommitButtonInput) {
  if (!onClick) return null
  const copy = commitButtonTooltipCopy(locale, remoteStatus)

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={copy}
        onClick={onClick}
        testId="status-commit-push"
        disabled={pending}
        busy={pending}
        compact={compact}
      >
        <span style={ICON_STYLE}>
          {pending ? <Loader2 size={13} className="animate-spin" /> : <GitCommitHorizontal size={13} />}
          {compact ? null : translate(locale, 'status.commit.label')}
        </span>
      </StatusBarAction>
    </>
  )
}
