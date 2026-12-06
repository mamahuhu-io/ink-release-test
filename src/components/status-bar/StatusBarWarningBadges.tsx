import { withStatusBadgeDefaults } from './statusBadgeDisplayDefaults'
import type { StatusBadgeDisplayOptions } from './statusBadgeDisplayDefaults'
import { Cpu, GitBranch, Terminal, Warning as AlertTriangle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import type { McpStatus } from '../../hooks/useMcpStatus'
import type { AiAgentStatus } from '../../lib/aiAgents'
import { translate, type AppLocale, type TranslationKey } from '../../lib/i18n'
import { openExternalUrl } from '../../utils/url'
import { CompactStatusActionBadge } from './StatusBarBadgePrimitives'


const MCP_TOOLTIP_KEYS = new Map<McpStatus, TranslationKey>([['not_installed', 'status.mcp.notConnected']])

const CLAUDE_INSTALL_URL = 'https://docs.anthropic.com/en/docs/claude-code'

function getMcpBadgeConfig(locale: AppLocale, status: McpStatus, onInstall?: () => void) {
  if (status === 'installed' || status === 'checking') return null
  const clickable = status === 'not_installed' && Boolean(onInstall)
  return {
    clickable,
    tooltip: translate(locale, MCP_TOOLTIP_KEYS.get(status) ?? 'status.mcp.unknown'),
    onClick: clickable ? onInstall : undefined,
  }
}

function getClaudeCodeBadgeConfig(locale: AppLocale, status: AiAgentStatus, version?: string | null) {
  if (status === 'checking') return null
  const missing = status === 'missing'
  const label = translate(locale, missing ? 'status.claude.missing' : 'status.claude.label')
  return {
    missing,
    label,
    tooltip: missing ? translate(locale, 'status.claude.install') : `${label}${version ? ` ${version}` : ''}`,
    onActivate: missing ? () => openExternalUrl(CLAUDE_INSTALL_URL) : undefined,
  }
}

interface StatusWarningRenderConfig {
  copyLabel: string
  onClick?: () => void
  testId: string
  className?: string
  icon: ReactNode
  label: ReactNode
  trailingWarning?: boolean
}

type StatusWarningBadgeProps = {
  showSeparator: boolean
  compact: boolean
  locale: AppLocale
} & (
  | { kind: 'conflict'; count: number; onClick?: () => void }
  | { kind: 'missingGit'; onClick?: () => void }
  | { kind: 'mcp'; status: McpStatus; onInstall?: () => void }
  | { kind: 'claude'; status: AiAgentStatus; version?: string | null }
)

type ConflictBadgeProps = StatusBadgeDisplayOptions & {
  count: number
  onClick?: () => void
}

type MissingGitBadgeProps = StatusBadgeDisplayOptions & {
  onClick?: () => void
}

type McpBadgeProps = StatusBadgeDisplayOptions & {
  status: McpStatus
  onInstall?: () => void
}

type ClaudeCodeBadgeProps = StatusBadgeDisplayOptions & {
  status: AiAgentStatus
  version?: string | null
}

function getMcpWarningRenderConfig(props: Extract<StatusWarningBadgeProps, { kind: 'mcp' }>): StatusWarningRenderConfig | null {
      const config = getMcpBadgeConfig(props.locale, props.status, props.onInstall)
      return (
        config && {
        copyLabel: config.tooltip,
        onClick: config.onClick,
        testId: 'status-mcp',
        className: 'text-[var(--accent-orange)]',
        icon: <Cpu size={13} />,
        label: 'MCP',
        trailingWarning: true,
      }
      )
    }

function getClaudeWarningRenderConfig(props: Extract<StatusWarningBadgeProps, { kind: 'claude' }>): StatusWarningRenderConfig | null {
      const config = getClaudeCodeBadgeConfig(props.locale, props.status, props.version)
      return (
        config && {
        copyLabel: config.tooltip,
        onClick: config.onActivate,
        testId: 'status-claude-code',
        className: config.missing ? 'text-[var(--accent-orange)]' : undefined,
        icon: <Terminal size={13} />,
        label: config.label,
        trailingWarning: config.missing,
      }
      )
    }

function getStatusWarningBadgeConfig(props: StatusWarningBadgeProps): StatusWarningRenderConfig | null {
  switch (props.kind) {
    case 'conflict':
      return {
        copyLabel: translate(props.locale, 'status.sync.resolveConflicts'),
        onClick: props.onClick,
        testId: 'status-conflict-count',
        className: 'text-[var(--destructive)]',
        icon: <AlertTriangle size={13} />,
        label: translate(props.locale, 'status.conflict.count', {
          count: props.count,
          plural: props.count > 1 ? 's' : '',
        }),
      }
    case 'missingGit':
      return {
        copyLabel: translate(props.locale, 'status.git.disabledTooltip'),
        onClick: props.onClick,
        testId: 'status-missing-git',
        className: 'text-[var(--accent-orange)]',
        icon: <GitBranch size={13} />,
        label: translate(props.locale, 'status.git.disabled'),
        trailingWarning: true,
      }
    case 'mcp': return getMcpWarningRenderConfig(props)
    case 'claude': return getClaudeWarningRenderConfig(props)
  }
}

function StatusWarningBadge(props: StatusWarningBadgeProps) {
  const config = getStatusWarningBadgeConfig(props)
  if (!config) return null

  return <CompactStatusActionBadge showSeparator={props.showSeparator} compact={props.compact} {...config} />
}

export function ConflictBadge({ count, onClick, ...displayOptions }: ConflictBadgeProps) {
  if (count <= 0) return null

  return (
    <StatusWarningBadge kind="conflict" count={count} onClick={onClick} {...withStatusBadgeDefaults(displayOptions)} />
  )
}

export function MissingGitBadge({ onClick, ...displayOptions }: MissingGitBadgeProps) {
  return <StatusWarningBadge kind="missingGit" onClick={onClick} {...withStatusBadgeDefaults(displayOptions)} />
}

export function McpBadge({ status, onInstall, ...displayOptions }: McpBadgeProps) {
  return (
    <StatusWarningBadge kind="mcp" status={status} onInstall={onInstall} {...withStatusBadgeDefaults(displayOptions)} />
  )
}

export function ClaudeCodeBadge({ status, version, ...displayOptions }: ClaudeCodeBadgeProps) {
  return (
    <StatusWarningBadge kind="claude" status={status} version={version} {...withStatusBadgeDefaults(displayOptions)} />
  )
}
