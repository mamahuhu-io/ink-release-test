import type { OptionalGitRemoteStatus } from './statusBadgeDisplayDefaults'
import { ArrowDown, ArrowsClockwise as RefreshCw, CircleNotch as Loader2, GitBranch, Warning as AlertTriangle } from '@phosphor-icons/react'
import { useRef, useState, type ReactNode } from 'react'
import type { ActionTooltipCopy } from '@/components/ui/action-tooltip'
import { Button } from '@/components/ui/button'
import { translate, type AppLocale, type TranslationKey } from '../../lib/i18n'
import type { GitRemoteStatus, SyncStatus } from '../../types'
import type { GitRepositoryOption } from '../../utils/gitRepositories'
import { useDismissibleLayer } from './useDismissibleLayer'
import { ICON_STYLE } from './styles'
import { StatusBarSeparator, StatusBarAction } from './StatusBarBadgePrimitives'


type SyncStatusIconInput = { status: SyncStatus; color: string; spinning: boolean }

type RemoteSummaryLineInput = { children: ReactNode }

type RemoteDivergenceItemInput = {
  count: number
  direction: 'ahead' | 'behind'
  locale: AppLocale
}

type RemoteStatusSummaryInput = {
  remoteStatus: GitRemoteStatus | null
  locale?: AppLocale
}

type PullActionInput = {
  remoteStatus: GitRemoteStatus | null
  locale?: AppLocale
  onPull?: () => void
  onClose: () => void
}

type BranchBadgeInput = {
  remoteStatus?: GitRemoteStatus | null
  showSeparator?: boolean
  compact?: boolean
  locale?: AppLocale
}

type GitStatusPopupInput = {
  status: SyncStatus
  remoteStatus: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  locale?: AppLocale
  onPull?: () => void
  onClose: () => void
}

type SyncBadgeInput = {
  status: SyncStatus
  lastSyncTime: number | null
  remoteStatus?: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  compact?: boolean
  locale?: AppLocale
}

const SYNC_LABEL_KEYS = new Map<SyncStatus, TranslationKey>([
  ['syncing', 'status.sync.syncing'],
  ['conflict', 'status.sync.conflict'],
  ['error', 'status.sync.failed'],
  ['pull_required', 'status.sync.pullRequired'],
])

const SYNC_COLORS = new Map<SyncStatus, string>([
  ['conflict', 'var(--accent-orange)'],
  ['error', 'var(--muted-foreground)'],
  ['pull_required', 'var(--accent-orange)'],
])

function formatElapsedSync(locale: AppLocale, lastSyncTime: number | null): string {
  if (!lastSyncTime) return translate(locale, 'status.sync.notSynced')
  const secs = Math.round((Date.now() - lastSyncTime) / 1000)
  return secs < 60
    ? translate(locale, 'status.sync.justNow')
    : translate(locale, 'status.sync.minutesAgo', {
        minutes: Math.floor(secs / 60),
      })
}

function formatSyncLabel(locale: AppLocale, status: SyncStatus, lastSyncTime: number | null): string {
  const labelKey = SYNC_LABEL_KEYS.get(status)
  return labelKey ? translate(locale, labelKey) : formatElapsedSync(locale, lastSyncTime)
}

function syncIconColor(status: SyncStatus): string {
  return SYNC_COLORS.get(status) ?? 'var(--accent-green)'
}

function SyncStatusIcon({ status, color, spinning }: SyncStatusIconInput) {
  const iconProps = {
    className: spinning ? 'animate-spin' : '',
    size: 13,
    style: { color },
  }

  if (status === 'syncing') return <Loader2 {...iconProps} />
  if (status === 'conflict') return <AlertTriangle {...iconProps} />
  if (status === 'pull_required') return <ArrowDown {...iconProps} />
  return <RefreshCw {...iconProps} />
}

function syncBadgeTooltipCopy(locale: AppLocale, status: SyncStatus): ActionTooltipCopy {
  if (status === 'conflict') return { label: translate(locale, 'status.sync.resolveConflicts') }
  if (status === 'syncing') return { label: translate(locale, 'status.sync.inProgress') }
  if (status === 'pull_required') return { label: translate(locale, 'status.sync.pullAndPush') }
  if (status === 'error') return { label: translate(locale, 'status.sync.retry') }
  return { label: translate(locale, 'status.sync.now') }
}

function syncStatusText(locale: AppLocale, status: SyncStatus): string {
  if (status === 'idle') return translate(locale, 'status.sync.synced')
  if (status === 'pull_required') return translate(locale, 'status.sync.pullRequired')
  if (status === 'conflict') return translate(locale, 'status.sync.conflicts')
  if (status === 'error') return translate(locale, 'status.sync.error')
  if (status === 'syncing') return translate(locale, 'status.sync.syncing')
  return status
}

function hasRemote(remoteStatus: GitRemoteStatus | null): boolean {
  return remoteStatus?.hasRemote ?? false
}

function branchLabel(remoteStatus: OptionalGitRemoteStatus): string | null {
  const branch = remoteStatus?.branch?.trim()
  return branch ? branch : null
}

type RemoteSummaryState = { kind: 'missing' } | { kind: 'inSync' } | { kind: 'diverged'; ahead: number; behind: number }

function pendingCommitCount(value: number | null | undefined): number {
  return value ?? 0
}

function getRemoteSummaryState(remoteStatus: GitRemoteStatus | null): RemoteSummaryState {
  if (!hasRemote(remoteStatus)) return { kind: 'missing' }

  const ahead = pendingCommitCount(remoteStatus?.ahead)
  const behind = pendingCommitCount(remoteStatus?.behind)
  return ahead === 0 && behind === 0 ? { kind: 'inSync' } : { kind: 'diverged', ahead, behind }
}

function RemoteSummaryLine({ children }: RemoteSummaryLineInput) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        marginBottom: 6,
        color: 'var(--muted-foreground)',
      }}
    >
      {children}
    </div>
  )
}

function RemoteDivergenceItem({
  count,
  direction,
  locale,
}: RemoteDivergenceItemInput) {
  if (count <= 0) return null

  const arrow = direction === 'ahead' ? '↑' : '↓'
  const titleKey = direction === 'ahead' ? 'status.remote.aheadTitle' : 'status.remote.behindTitle'
  const labelKey = direction === 'ahead' ? 'status.remote.ahead' : 'status.remote.behind'
  const style = direction === 'behind' ? { color: 'var(--accent-orange)' } : undefined

  return (
    <span
      title={translate(locale, titleKey, {
        count,
        plural: count > 1 ? 's' : '',
      })}
      style={style}
    >
      {arrow} {translate(locale, labelKey, { count })}
    </span>
  )
}

function RemoteStatusSummary({
  remoteStatus,
  locale = 'en',
}: RemoteStatusSummaryInput) {
  const state = getRemoteSummaryState(remoteStatus)
  const branch = branchLabel(remoteStatus)

  if (state.kind === 'missing') {
    return (
      <>
        {branch && <RemoteSummaryLine>{translate(locale, 'status.git.branchLine', { branch })}</RemoteSummaryLine>}
        <div style={{ color: 'var(--muted-foreground)', marginBottom: 6 }}>
          {translate(locale, 'status.remote.noneConfigured')}
        </div>
      </>
    )
  }

  const upstreamMissing = remoteStatus?.hasUpstream === false

  if (state.kind === 'inSync') {
    return (
      <>
        {branch && <RemoteSummaryLine>{translate(locale, 'status.git.branchLine', { branch })}</RemoteSummaryLine>}
        <RemoteSummaryLine>
          {upstreamMissing
            ? translate(locale, 'status.remote.noUpstream', {
                branch: branch ?? translate(locale, 'status.git.unknownBranch'),
              })
            : translate(locale, 'status.remote.inSync')}
        </RemoteSummaryLine>
      </>
    )
  }

  return (
    <>
      {branch && <RemoteSummaryLine>{translate(locale, 'status.git.branchLine', { branch })}</RemoteSummaryLine>}
      <RemoteSummaryLine>
        <RemoteDivergenceItem count={state.ahead} direction="ahead" locale={locale} />
        <RemoteDivergenceItem count={state.behind} direction="behind" locale={locale} />
      </RemoteSummaryLine>
    </>
  )
}

function PullAction({
  remoteStatus,
  locale = 'en',
  onPull,
  onClose,
}: PullActionInput) {
  if (!hasRemote(remoteStatus)) return null
  if (remoteStatus?.hasUpstream === false) return null

  return (
    <div
      style={{
        display: 'flex',
        gap: 4,
        marginTop: 6,
        borderTop: '1px solid var(--border)',
        paddingTop: 6,
      }}
    >
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => {
          onPull?.()
          onClose()
        }}
        className="h-6 gap-1 rounded-sm border-border bg-transparent px-2 text-[11px] text-foreground hover:bg-[var(--hover)]"
        data-testid="git-status-pull-btn"
      >
        <ArrowDown size={11} />
        {translate(locale, 'status.sync.pull')}
      </Button>
    </div>
  )
}

export function BranchBadge({
  remoteStatus,
  showSeparator = true,
  compact = false,
  locale = 'en',
}: BranchBadgeInput) {
  const branch = branchLabel(remoteStatus)
  if (!branch) return null

  return (
    <>
      <StatusBarSeparator show={showSeparator} />
      <StatusBarAction
        copy={{
          label: translate(locale, 'status.git.currentBranch', { branch }),
        }}
        testId="status-git-branch"
        ariaLabel={translate(locale, 'status.git.currentBranch', { branch })}
        compact={compact}
      >
        <span style={ICON_STYLE}>
          <GitBranch size={12} />
          {compact ? null : branch}
        </span>
      </StatusBarAction>
    </>
  )
}

function GitStatusPopup({
  status,
  remoteStatus,
  locale = 'en',
  onPull,
  onClose,
}: GitStatusPopupInput) {
  return (
    <div
      data-testid="git-status-popup"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: 4,
        background: 'var(--sidebar)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: 8,
        minWidth: 220,
        boxShadow: '0 4px 12px var(--shadow-dialog)',
        zIndex: 1000,
        fontSize: 12,
        color: 'var(--foreground)',
      }}
    >
      <RemoteStatusSummary remoteStatus={remoteStatus} locale={locale} />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          marginBottom: 4,
          color: 'var(--muted-foreground)',
        }}
      >
        {translate(locale, 'status.sync.status', {
          status: syncStatusText(locale, status),
        })}
      </div>
      <PullAction remoteStatus={remoteStatus} locale={locale} onPull={onPull} onClose={onClose} />
    </div>
  )
}

export function SyncBadge(options: SyncBadgeInput) {
  const {
    status,
    lastSyncTime,
    remoteStatus,
    repositories,
    selectedRepositoryPath,
    onRepositoryChange,
    onTriggerSync,
    onPullAndPush,
    onOpenConflictResolver,
    compact = false,
    locale = 'en',
  } = options
  const [showPopup, setShowPopup] = useState(false)
  const popupRef = useRef<HTMLDivElement>(null)
  const isSyncing = status === 'syncing'

  useDismissibleLayer(showPopup, popupRef, () => setShowPopup(false))

  const handleClick = () => {
    if (status === 'conflict') {
      onOpenConflictResolver?.()
      return
    }

    if (status === 'pull_required') {
      onPullAndPush?.()
      return
    }

    setShowPopup((value) => !value)
  }

  return (
    <div ref={popupRef} style={{ position: 'relative' }}>
      <StatusBarAction
        copy={syncBadgeTooltipCopy(locale, status)}
        onClick={handleClick}
        testId="status-sync"
        compact={compact}
      >
        <span style={ICON_STYLE}>
          <SyncStatusIcon status={status} color={syncIconColor(status)} spinning={isSyncing} />
          {compact ? null : formatSyncLabel(locale, status, lastSyncTime)}
        </span>
      </StatusBarAction>
      {showPopup && (
        <GitStatusPopup
          status={status}
          remoteStatus={remoteStatus ?? null}
          repositories={repositories}
          selectedRepositoryPath={selectedRepositoryPath}
          onRepositoryChange={onRepositoryChange}
          locale={locale}
          onPull={onTriggerSync}
          onClose={() => setShowPopup(false)}
        />
      )}
    </div>
  )
}
