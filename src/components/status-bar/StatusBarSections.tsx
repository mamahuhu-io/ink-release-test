import { BookOpen, Megaphone, Package, type IconProps } from '@phosphor-icons/react'
import type { ComponentType, MouseEventHandler } from 'react'
import type { McpStatus } from '../../hooks/useMcpStatus'
import type { ThemeMode } from '../../lib/themeMode'
import { translate, type AppLocale, type TranslationKey } from '../../lib/i18n'
import { useStatusBarAddRemote } from '../../hooks/useStatusBarAddRemote'
import type { GitRemoteStatus, SyncStatus } from '../../types'
import { rememberFeedbackDialogOpener } from '../../lib/feedbackDialogOpener'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { AddRemoteModal } from '../AddRemoteModal'
import { Button } from '@/components/ui/button'
import {
  BranchBadge,
  CommitButton,
  ConflictBadge,
  ChangesBadge,
  McpBadge,
  MissingGitBadge,
  NoRemoteBadge,
  OfflineBadge,
  PulseBadge,
  SyncBadge,
  FolderReloadingBadge,
} from './StatusBarBadges'
import { ICON_STYLE, SEP_STYLE } from './styles'
import type { RecentFolder } from '../../models/documentRoots'
import { DocumentStatisticsSlot } from './DocumentStatisticsPortal'
import { DocumentFolderMenu } from '../DocumentFolderMenu'
import { StatusBarZoom, StatusBarAppearance } from './StatusBarDisplayControls'
import type { GitRepositoryOption } from '../../utils/gitRepositories'

interface StatusBarPrimarySectionProps {
  modifiedCount: number
  documentRootPath: string
  recentFolders: RecentFolder[]
  onSelectFolder: (path: string) => void
  onOpenFolder?: () => void
  onCreateFolder?: () => void
  onCloneRepository?: () => void
  onAddRemote?: () => void
  onClickPending?: () => void
  onClickPulse?: () => void
  onCommitPush?: () => void
  commitActionPending?: boolean
  gitFeaturesEnabled?: boolean
  onInitializeGit?: () => void
  isOffline?: boolean
  isFolderReloading?: boolean
  hasGitRepository?: boolean
  syncStatus: SyncStatus
  lastSyncTime: number | null
  conflictCount: number
  remoteStatus?: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  buildNumber?: string
  onCheckForUpdates?: () => void
  mcpStatus?: McpStatus
  onInstallMcp?: () => void
  stacked?: boolean
  compact?: boolean
  locale?: AppLocale
}

interface StatusBarSecondarySectionProps {
  documentCount: number
  zoomLevel: number
  themeMode?: ThemeMode
  onZoomReset?: () => void
  onToggleThemeMode?: () => void
  onOpenFeedback?: () => void
  onOpenDocs?: () => void
  onOpenSettings?: () => void
  stacked?: boolean
  compact?: boolean
  locale?: AppLocale
}

function BuildNumberButton({
  buildNumber,
  onCheckForUpdates,
  compact,
  locale,
}: {
  buildNumber?: string
  onCheckForUpdates?: () => void
  compact: boolean
  locale: AppLocale
}) {
  const className = compact
    ? 'h-6 min-w-0 gap-1 rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground'
    : 'h-auto gap-1 rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground'

  return (
    <ActionTooltip copy={{ label: translate(locale, 'status.update.check') }} side="top">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className={className}
        onClick={onCheckForUpdates}
        aria-label={translate(locale, 'status.update.check')}
        aria-disabled={onCheckForUpdates ? undefined : true}
        data-testid="status-build-number"
      >
        <span style={ICON_STYLE}>
          <Package size={13} weight="regular" />
          {compact ? null : (buildNumber ?? translate(locale, 'status.build.unknown'))}
        </span>
      </Button>
    </ActionTooltip>
  )
}

function StatusBarPrimaryBadges(options: {
  modifiedCount: number
  visibleRemoteStatus: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onAddRemote: () => void
  onClickPending?: () => void
  onCommitPush?: () => void
  commitActionPending?: boolean
  gitFeaturesEnabled: boolean
  onInitializeGit?: () => void
  syncStatus: SyncStatus
  lastSyncTime: number | null
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  conflictCount: number
  onClickPulse?: () => void
  hasGitRepository: boolean
  mcpStatus?: McpStatus
  onInstallMcp?: () => void
  isOffline: boolean
  isFolderReloading: boolean
  compact: boolean
  locale: AppLocale
}) {
  const { gitFeaturesEnabled, onInitializeGit, hasGitRepository, mcpStatus, onInstallMcp, isOffline, isFolderReloading, compact, locale } = options
  return (
    <>
      <OfflineBadge isOffline={isOffline} showSeparator={!compact} compact={compact} locale={locale} />
      <FolderReloadingBadge isReloading={isFolderReloading} showSeparator={!compact} compact={compact} locale={locale} />
      {gitFeaturesEnabled && hasGitRepository ? (
        <StatusBarRepositoryBadges {...options} />
      ) : gitFeaturesEnabled ? (
        <MissingGitBadge onClick={onInitializeGit} showSeparator={!compact} compact={compact} locale={locale} />
      ) : null}
      {mcpStatus && (
        <McpBadge
          status={mcpStatus}
          onInstall={onInstallMcp}
          showSeparator={!compact}
          compact={compact}
          locale={locale}
        />
      )}
    </>
  )
}

type PrimaryBadgeOptions = Parameters<typeof StatusBarPrimaryBadges>[0]

function StatusBarRepositoryBadges(options: PrimaryBadgeOptions) {
  const { visibleRemoteStatus, onAddRemote, modifiedCount, onClickPending, onCommitPush, commitActionPending, syncStatus, lastSyncTime, repositories, selectedRepositoryPath, onRepositoryChange, onTriggerSync, onPullAndPush, onOpenConflictResolver, conflictCount, onClickPulse, compact, locale } = options
  const presentation = { showSeparator: !compact, compact, locale }
  return (
    <>
      <BranchBadge {...presentation} remoteStatus={visibleRemoteStatus} />
      <NoRemoteBadge {...presentation} remoteStatus={visibleRemoteStatus} onAddRemote={onAddRemote} />
      <ChangesBadge {...presentation} count={modifiedCount} onClick={onClickPending} />
      <CommitButton {...presentation} onClick={onCommitPush} remoteStatus={visibleRemoteStatus} pending={commitActionPending} />
      <SyncBadge
        status={syncStatus} lastSyncTime={lastSyncTime} remoteStatus={visibleRemoteStatus}
        repositories={repositories} selectedRepositoryPath={selectedRepositoryPath} onRepositoryChange={onRepositoryChange}
        onTriggerSync={onTriggerSync} onPullAndPush={onPullAndPush} onOpenConflictResolver={onOpenConflictResolver}
        compact={compact} locale={locale}
      />
      <ConflictBadge {...presentation} count={conflictCount} onClick={onOpenConflictResolver} />
      <PulseBadge {...presentation} onClick={onClickPulse} />
    </>
  )
}

type StatusLinkButtonProps = {
  compact: boolean
  icon: ComponentType<IconProps>
  labelKey: TranslationKey
  locale: AppLocale
  onClick: MouseEventHandler<HTMLButtonElement>
  testId: string
  tooltipKey: TranslationKey
}

function StatusLinkButton({
  compact,
  icon: Icon,
  labelKey,
  locale,
  onClick,
  testId,
  tooltipKey,
}: StatusLinkButtonProps) {
  const className = compact
    ? 'h-6 w-6 rounded-sm p-0 text-muted-foreground hover:text-foreground'
    : 'h-6 px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground'

  return (
    <ActionTooltip copy={{ label: translate(locale, tooltipKey) }} side="top">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className={className}
        onClick={onClick}
        aria-label={translate(locale, tooltipKey)}
        data-testid={testId}
      >
        <Icon size={14} weight="regular" />
        {compact ? null : translate(locale, labelKey)}
      </Button>
    </ActionTooltip>
  )
}

function FeedbackButton({
  compact,
  locale,
  onOpenFeedback,
}: {
  compact: boolean
  locale: AppLocale
  onOpenFeedback: () => void
}) {
  return (
    <StatusLinkButton
      compact={compact}
      icon={Megaphone}
      labelKey="status.feedback.label"
      locale={locale}
      onClick={(event) => {
        rememberFeedbackDialogOpener(event.currentTarget)
        onOpenFeedback()
      }}
      testId="status-feedback"
      tooltipKey="status.feedback.contribute"
    />
  )
}

function DocsButton({ compact, locale, onOpenDocs }: { compact: boolean; locale: AppLocale; onOpenDocs: () => void }) {
  return (
    <StatusLinkButton
      compact={compact}
      icon={BookOpen}
      labelKey="status.docs.label"
      locale={locale}
      onClick={onOpenDocs}
      testId="status-docs"
      tooltipKey="status.docs.open"
    />
  )
}

function primarySectionStyle(stacked: boolean, compact: boolean) {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: compact ? 8 : 12,
    rowGap: stacked ? 4 : 0,
    flex: 1,
    minWidth: 0,
    width: stacked ? '100%' : 'auto',
    flexBasis: stacked ? '100%' : 'auto',
    flexWrap: stacked ? 'wrap' : 'nowrap',
  } as const
}

function PrimarySeparator({ compact }: { compact: boolean }) {
  return compact ? null : <span style={SEP_STYLE}>|</span>
}

function StatusBarGitControls(
  options: StatusBarPrimarySectionProps & {
    compact: boolean
    locale: AppLocale
  },
) {
  const { documentRootPath, onAddRemote, gitFeaturesEnabled, hasGitRepository, remoteStatus, selectedRepositoryPath } = options
  const gitRepositoryPath = selectedRepositoryPath || documentRootPath
  const { openAddRemote, closeAddRemote, showAddRemote, visibleRemoteStatus, handleRemoteConnected } =
    useStatusBarAddRemote({
    repositoryPath: gitRepositoryPath,
    hasGitRepository: gitFeaturesEnabled !== false && hasGitRepository !== false,
    remoteStatus,
    onAddRemote,
  })

  return (
    <>
      <StatusBarPrimaryBadges
        {...options}
        visibleRemoteStatus={visibleRemoteStatus}
        selectedRepositoryPath={gitRepositoryPath}
        onAddRemote={() => { void openAddRemote() }}
        gitFeaturesEnabled={gitFeaturesEnabled !== false}
        hasGitRepository={hasGitRepository !== false}
        isOffline={options.isOffline === true}
        isFolderReloading={options.isFolderReloading === true}
      />
      <AddRemoteModal
        locale={options.locale}
        open={showAddRemote}
        repositoryPath={gitRepositoryPath}
        onClose={closeAddRemote}
        onRemoteConnected={handleRemoteConnected}
      />
    </>
  )
}

export function StatusBarPrimarySection(options: StatusBarPrimarySectionProps) {
  const { modifiedCount, documentRootPath, recentFolders, onSelectFolder, onAddRemote, onClickPending, onClickPulse, onCommitPush, commitActionPending = false, gitFeaturesEnabled = true, onInitializeGit, isOffline = false, isFolderReloading = false, hasGitRepository = true, syncStatus, lastSyncTime, conflictCount, remoteStatus, repositories, selectedRepositoryPath, onRepositoryChange, onTriggerSync, onPullAndPush, onOpenConflictResolver, buildNumber, onCheckForUpdates, mcpStatus, onInstallMcp, locale = 'en', stacked = false, compact = false } = options
  return (
    <div style={primarySectionStyle(stacked, compact)}>
      <DocumentFolderMenu {...options} compact={compact} locale={locale} />
      <PrimarySeparator compact={compact} />
      <BuildNumberButton
        buildNumber={buildNumber}
        onCheckForUpdates={onCheckForUpdates}
        compact={compact}
        locale={locale}
      />
      <StatusBarGitControls
        modifiedCount={modifiedCount}
        documentRootPath={documentRootPath}
        recentFolders={recentFolders}
        onSelectFolder={onSelectFolder}
        remoteStatus={remoteStatus}
        repositories={repositories}
        selectedRepositoryPath={selectedRepositoryPath}
        onRepositoryChange={onRepositoryChange}
        onAddRemote={onAddRemote}
        onClickPending={onClickPending}
        onCommitPush={onCommitPush}
        commitActionPending={commitActionPending}
        gitFeaturesEnabled={gitFeaturesEnabled}
        onInitializeGit={onInitializeGit}
        syncStatus={syncStatus}
        lastSyncTime={lastSyncTime}
        onTriggerSync={onTriggerSync}
        onPullAndPush={onPullAndPush}
        onOpenConflictResolver={onOpenConflictResolver}
        conflictCount={conflictCount}
        onClickPulse={onClickPulse}
        hasGitRepository={hasGitRepository}
        mcpStatus={mcpStatus}
        onInstallMcp={onInstallMcp}
        isOffline={isOffline}
        isFolderReloading={isFolderReloading}
        compact={compact}
        locale={locale}
      />
    </div>
  )
}

export function StatusBarSecondarySection(options: StatusBarSecondarySectionProps) {
  const { documentCount, zoomLevel, themeMode = 'light', onZoomReset, onToggleThemeMode, onOpenFeedback, onOpenDocs, onOpenSettings, locale = 'en', stacked = false, compact = false } = options
  void documentCount

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: stacked ? 'flex-end' : 'flex-start',
        gap: compact ? 8 : 12,
        flexShrink: 0,
        width: stacked ? '100%' : 'auto',
      }}
    >
      <DocumentStatisticsSlot />
      <StatusBarZoom zoomLevel={zoomLevel} onZoomReset={onZoomReset} locale={locale} />
      {onOpenFeedback && <FeedbackButton compact={compact} locale={locale} onOpenFeedback={onOpenFeedback} />}
      {onOpenDocs && <DocsButton compact={compact} locale={locale} onOpenDocs={onOpenDocs} />}
      <StatusBarAppearance themeMode={themeMode} onToggleThemeMode={onToggleThemeMode} onOpenSettings={onOpenSettings} locale={locale} />
    </div>
  )
}
